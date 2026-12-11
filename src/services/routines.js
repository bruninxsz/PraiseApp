const DEMO_STORAGE_PREFIX = 'praiseapp-routines:'

function storageKey(userId) {
  return `${DEMO_STORAGE_PREFIX}${userId || 'guest'}`
}

function readDemoData(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)) || '{}')
    return {
      routines: Array.isArray(saved.routines) ? saved.routines : [],
      sessions: Array.isArray(saved.sessions) ? saved.sessions : [],
    }
  } catch {
    return { routines: [], sessions: [] }
  }
}

function writeDemoData(userId, data) {
  localStorage.setItem(storageKey(userId), JSON.stringify(data))
}

function normalizeRoutine(routine) {
  return {
    ...routine,
    frequency_days: routine.frequency_days || [],
    exercises: [...(routine.routine_exercises || routine.exercises || [])]
      .sort((a, b) => Number(a.position || 0) - Number(b.position || 0)),
  }
}

function newId() {
  return globalThis.crypto?.randomUUID?.() || `demo-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export async function loadRoutineData({ supabase, userId, demo }) {
  if (demo || !supabase) {
    const data = readDemoData(userId)
    return { routines: data.routines.map(normalizeRoutine), sessions: data.sessions }
  }

  const [routineResult, sessionResult] = await Promise.all([
    supabase.from('training_routines').select('*, routine_exercises(*)').order('created_at', { ascending: false }),
    supabase.from('routine_training_sessions').select('*').order('started_at', { ascending: false }),
  ])
  if (routineResult.error) throw routineResult.error
  if (sessionResult.error) throw sessionResult.error
  return {
    routines: (routineResult.data || []).map(normalizeRoutine),
    sessions: sessionResult.data || [],
  }
}

export async function saveRoutine({ supabase, userId, demo, routine }) {
  const payload = {
    p_id: routine.id || null,
    p_name: routine.name.trim(),
    p_description: routine.description.trim(),
    p_goal: routine.goal,
    p_estimated_duration_minutes: Number(routine.estimated_duration_minutes),
    p_frequency_days: routine.frequency_days,
    p_difficulty: routine.difficulty,
    p_is_active: Boolean(routine.is_active),
    p_exercises: routine.exercises.map((exercise, index) => ({
      title: exercise.title.trim(),
      instructions: (exercise.instructions || '').trim(),
      estimated_minutes: Number(exercise.estimated_minutes || 1),
      position: index,
    })),
  }

  if (demo || !supabase) {
    const data = readDemoData(userId)
    const id = routine.id || newId()
    const previous = data.routines.find((item) => item.id === id)
    const exercises = payload.p_exercises.map((exercise, index) => ({ ...exercise, id: routine.exercises[index]?.id || newId() }))
    const saved = normalizeRoutine({
      ...previous,
      id,
      user_id: userId,
      name: payload.p_name,
      description: payload.p_description,
      goal: payload.p_goal,
      estimated_duration_minutes: payload.p_estimated_duration_minutes,
      frequency_days: payload.p_frequency_days,
      difficulty: payload.p_difficulty,
      is_active: payload.p_is_active,
      exercises,
      created_at: previous?.created_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    data.routines = [saved, ...data.routines.filter((item) => item.id !== id)]
    writeDemoData(userId, data)
    return saved
  }

  const { data, error } = await supabase.rpc('save_training_routine', payload)
  if (error) throw error
  const { data: saved, error: loadError } = await supabase
    .from('training_routines')
    .select('*, routine_exercises(*)')
    .eq('id', data)
    .single()
  if (loadError) throw loadError
  return normalizeRoutine(saved)
}

export async function setRoutineActive({ supabase, userId, demo, routineId, active }) {
  if (demo || !supabase) {
    const data = readDemoData(userId)
    data.routines = data.routines.map((routine) => routine.id === routineId
      ? { ...routine, is_active: active, updated_at: new Date().toISOString() }
      : routine)
    writeDemoData(userId, data)
    return data.routines.find((routine) => routine.id === routineId)
  }
  const { data, error } = await supabase.from('training_routines').update({ is_active: active, updated_at: new Date().toISOString() }).eq('id', routineId).select('*, routine_exercises(*)').single()
  if (error) throw error
  return normalizeRoutine(data)
}

export async function deleteRoutine({ supabase, userId, demo, routineId }) {
  if (demo || !supabase) {
    const data = readDemoData(userId)
    data.routines = data.routines.filter((routine) => routine.id !== routineId)
    data.sessions = data.sessions.map((session) => session.routine_id === routineId ? { ...session, routine_id: null } : session)
    writeDemoData(userId, data)
    return
  }
  const { error } = await supabase.from('training_routines').delete().eq('id', routineId)
  if (error) throw error
}

export async function startRoutineSession({ supabase, userId, demo, routine }) {
  const startedAt = new Date().toISOString()
  const session = {
    user_id: userId,
    routine_id: routine.id,
    routine_name: routine.name,
    started_at: startedAt,
    completed_at: null,
    actual_duration_minutes: null,
    exercises_completed: 0,
    exercises_total: routine.exercises.length,
    completed_exercise_ids: [],
    status: 'in_progress',
    created_at: startedAt,
  }
  if (demo || !supabase) {
    session.id = newId()
    const data = readDemoData(userId)
    data.sessions.unshift(session)
    writeDemoData(userId, data)
    return session
  }
  const { data, error } = await supabase.from('routine_training_sessions').insert(session).select().single()
  if (error) throw error
  return data
}

export async function updateRoutineSession({ supabase, userId, demo, session, updates }) {
  const next = { ...session, ...updates }
  if (demo || !supabase) {
    const data = readDemoData(userId)
    data.sessions = data.sessions.map((item) => item.id === session.id ? next : item)
    writeDemoData(userId, data)
    return next
  }
  const { data, error } = await supabase.from('routine_training_sessions').update(updates).eq('id', session.id).select().single()
  if (error) throw error
  return data
}

export async function finishRoutineSession({ supabase, userId, demo, session, durationMinutes, completedExerciseIds }) {
  return updateRoutineSession({
    supabase,
    userId,
    demo,
    session,
    updates: {
      status: 'completed',
      completed_at: new Date().toISOString(),
      actual_duration_minutes: durationMinutes,
      exercises_completed: completedExerciseIds.length,
      completed_exercise_ids: completedExerciseIds,
    },
  })
}

export async function cancelRoutineSession({ supabase, userId, demo, session }) {
  return updateRoutineSession({
    supabase,
    userId,
    demo,
    session,
    updates: { status: 'cancelled', completed_at: new Date().toISOString() },
  })
}
