<script setup>
import { computed, inject, onMounted, ref } from 'vue'
import { publicRoutines, routineDifficulties, routineGoals, weekdays } from '../data/publicRoutines'
import {
  cancelRoutineSession,
  deleteRoutine as removeRoutine,
  finishRoutineSession,
  loadRoutineData,
  saveRoutine,
  setRoutineActive,
  startRoutineSession,
  updateRoutineSession,
} from '../services/routines'

const { supabase, user, notify, recordTrainingSession } = inject('praiseapp')
const sections = [
  { id: 'mine', label: 'Minhas rotinas', icon: 'calendar' },
  { id: 'explore', label: 'Explorar rotinas', icon: 'search' },
  { id: 'history', label: 'Histórico', icon: 'activity' },
]

const activeSection = ref('mine')
const routines = ref([])
const sessions = ref([])
const isLoading = ref(true)
const isSaving = ref(false)
const isStarting = ref(false)
const pageError = ref('')
const searchTerm = ref('')
const goalFilter = ref('Todos os objetivos')
const difficultyFilter = ref('Todos os níveis')
const showForm = ref(false)
const formError = ref('')
const editingRoutineId = ref(null)
const formData = ref(blankRoutine())
const selectedRoutine = ref(null)
const confirmDelete = ref(null)
const currentSession = ref(null)
const currentRoutine = ref(null)
const completedExerciseIds = ref([])
const isUpdatingProgress = ref(false)

const isDemo = computed(() => !supabase || user.value?.id === 'demo-user')
const userId = computed(() => user.value?.id || 'guest')
const completedSessions = computed(() => sessions.value.filter((session) => session.status === 'completed'))
const orderedSessions = computed(() => [...sessions.value].sort((a, b) => new Date(b.started_at) - new Date(a.started_at)))
const visibleLibrary = computed(() => publicRoutines.filter((routine) => {
  const term = searchTerm.value.trim().toLocaleLowerCase('pt-BR')
  const matchesTerm = !term || `${routine.name} ${routine.description} ${routine.author}`.toLocaleLowerCase('pt-BR').includes(term)
  const matchesGoal = goalFilter.value === 'Todos os objetivos' || routine.goal === goalFilter.value
  const matchesDifficulty = difficultyFilter.value === 'Todos os níveis' || routine.difficulty === difficultyFilter.value
  return matchesTerm && matchesGoal && matchesDifficulty
}))
const totalTrainingMinutes = computed(() => completedSessions.value.reduce((sum, session) => sum + Number(session.actual_duration_minutes || 0), 0))
const weeklyFrequency = computed(() => new Set(completedSessions.value.filter((session) => withinLastDays(session.completed_at || session.started_at, 7)).map((session) => localDateKey(session.completed_at || session.started_at))).size)
const currentStreak = computed(() => {
  const practiceDays = new Set(completedSessions.value.map((session) => localDateKey(session.completed_at || session.started_at)))
  let count = 0
  const cursor = new Date()
  cursor.setHours(0, 0, 0, 0)
  if (!practiceDays.has(localDateKey(cursor))) cursor.setDate(cursor.getDate() - 1)
  while (practiceDays.has(localDateKey(cursor))) {
    count += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return count
})
const routineCounts = computed(() => completedSessions.value.reduce((counts, session) => {
  if (session.routine_id) counts[session.routine_id] = (counts[session.routine_id] || 0) + 1
  return counts
}, {}))
const weeklyActivity = computed(() => {
  const days = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const day = new Date()
    day.setHours(0, 0, 0, 0)
    day.setDate(day.getDate() - offset)
    const key = localDateKey(day)
    const daySessions = completedSessions.value.filter((session) => localDateKey(session.completed_at || session.started_at) === key)
    days.push({
      key,
      label: new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(day).replace('.', ''),
      count: daySessions.length,
      minutes: daySessions.reduce((sum, session) => sum + Number(session.actual_duration_minutes || 0), 0),
    })
  }
  return days
})
const maxWeeklyMinutes = computed(() => Math.max(1, ...weeklyActivity.value.map((day) => day.minutes)))
const editingRoutine = computed(() => routines.value.find((routine) => routine.id === editingRoutineId.value))
const currentExerciseCount = computed(() => currentRoutine.value?.exercises?.length || currentSession.value?.exercises_total || 0)
const currentProgress = computed(() => currentExerciseCount.value ? Math.round(completedExerciseIds.value.length / currentExerciseCount.value * 100) : 0)

function blankRoutine() {
  return {
    name: '',
    description: '',
    goal: routineGoals[0],
    estimated_duration_minutes: 15,
    frequency_days: [],
    difficulty: 'Iniciante',
    is_active: true,
    exercises: [{ title: '', instructions: '', estimated_minutes: 5 }],
  }
}

function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function withinLastDays(value, days) {
  const date = new Date(value)
  const start = new Date()
  start.setHours(0, 0, 0, 0)
  start.setDate(start.getDate() - (days - 1))
  return date >= start && date <= new Date()
}

function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '—'
  return new Intl.DateTimeFormat('pt-BR', options).format(new Date(value)).replace('.', '')
}

function completedCount(routineId) {
  return routineCounts.value[routineId] || 0
}

function activeSessionFor(routineId) {
  return sessions.value.find((session) => session.routine_id === routineId && session.status === 'in_progress')
}

async function loadData() {
  isLoading.value = true
  pageError.value = ''
  try {
    const data = await loadRoutineData({ supabase, userId: userId.value, demo: isDemo.value })
    routines.value = data.routines
    sessions.value = data.sessions
  } catch (error) {
    console.error('Falha ao carregar dados das rotinas:', error)
    pageError.value = 'Não foi possível carregar suas rotinas e seu histórico. Confira a configuração do banco e tente novamente.'
  } finally {
    isLoading.value = false
  }
}

function openCreate(routine = null) {
  editingRoutineId.value = null
  formError.value = ''
  formData.value = routine
    ? {
        ...blankRoutine(),
        name: routine.name,
        description: routine.description,
        goal: routine.goal,
        estimated_duration_minutes: routine.estimated_duration_minutes,
        difficulty: routine.difficulty,
        frequency_days: [],
        exercises: routine.exercises.map((exercise) => ({ ...exercise, id: undefined })),
      }
    : blankRoutine()
  showForm.value = true
}

function openEdit(routine) {
  editingRoutineId.value = routine.id
  formError.value = ''
  formData.value = {
    name: routine.name,
    description: routine.description || '',
    goal: routine.goal,
    estimated_duration_minutes: routine.estimated_duration_minutes,
    frequency_days: [...(routine.frequency_days || [])],
    difficulty: routine.difficulty || 'Iniciante',
    is_active: routine.is_active,
    exercises: routine.exercises.map((exercise) => ({ ...exercise })),
  }
  showForm.value = true
}

function editSelectedRoutine() {
  const routine = selectedRoutine.value
  selectedRoutine.value = null
  if (routine) openEdit(routine)
}

function addExercise() {
  formData.value.exercises.push({ title: '', instructions: '', estimated_minutes: 5 })
}

function removeExercise(index) {
  if (formData.value.exercises.length === 1) {
    formData.value.exercises[0] = { title: '', instructions: '', estimated_minutes: 5 }
    return
  }
  formData.value.exercises.splice(index, 1)
}

async function submitRoutine() {
  const draft = formData.value
  if (!draft.name.trim()) { formError.value = 'Dê um nome para sua rotina.'; return }
  if (!Number.isInteger(Number(draft.estimated_duration_minutes)) || Number(draft.estimated_duration_minutes) < 1 || Number(draft.estimated_duration_minutes) > 300) {
    formError.value = 'A duração da rotina deve ficar entre 1 e 300 minutos.'
    return
  }
  if (!draft.exercises.length || draft.exercises.some((exercise) => !exercise.title.trim())) {
    formError.value = 'Adicione pelo menos um exercício e preencha o nome de cada um.'
    return
  }
  if (draft.exercises.some((exercise) => !Number.isInteger(Number(exercise.estimated_minutes)) || Number(exercise.estimated_minutes) < 1 || Number(exercise.estimated_minutes) > 300)) {
    formError.value = 'O tempo sugerido de cada exercício deve ficar entre 1 e 300 minutos.'
    return
  }
  isSaving.value = true
  formError.value = ''
  try {
    const saved = await saveRoutine({
      supabase,
      userId: userId.value,
      demo: isDemo.value,
      routine: { ...draft, id: editingRoutineId.value },
    })
    const existingIndex = routines.value.findIndex((routine) => routine.id === saved.id)
    if (existingIndex >= 0) routines.value.splice(existingIndex, 1, saved)
    else routines.value.unshift(saved)
    showForm.value = false
    notify(editingRoutineId.value ? 'Rotina atualizada.' : 'Rotina adicionada à sua biblioteca.')
  } catch (error) {
    console.error('Falha ao salvar rotina:', error)
    formError.value = 'Não foi possível salvar a rotina. Confira se o schema de rotinas foi aplicado no Supabase.'
  } finally {
    isSaving.value = false
  }
}

async function toggleRoutine(routine) {
  try {
    const updated = await setRoutineActive({ supabase, userId: userId.value, demo: isDemo.value, routineId: routine.id, active: !routine.is_active })
    Object.assign(routine, updated)
    notify(routine.is_active ? 'Rotina ativada.' : 'Rotina pausada.')
  } catch (error) {
    console.error('Falha ao alterar status da rotina:', error)
    notify('Não foi possível alterar o status desta rotina.')
  }
}

async function deleteSelectedRoutine() {
  if (!confirmDelete.value) return
  const routine = confirmDelete.value
  try {
    await removeRoutine({ supabase, userId: userId.value, demo: isDemo.value, routineId: routine.id })
    routines.value = routines.value.filter((item) => item.id !== routine.id)
    sessions.value = sessions.value.map((session) => session.routine_id === routine.id ? { ...session, routine_id: null } : session)
    confirmDelete.value = null
    if (selectedRoutine.value?.id === routine.id) selectedRoutine.value = null
    notify('Rotina excluída.')
  } catch (error) {
    console.error('Falha ao excluir rotina:', error)
    notify('Não foi possível excluir esta rotina.')
  }
}

async function addToLibrary(routine) {
  try {
    const saved = await saveRoutine({
      supabase,
      userId: userId.value,
      demo: isDemo.value,
      routine: { ...routine, id: null, frequency_days: [], is_active: true },
    })
    routines.value.unshift(saved)
    activeSection.value = 'mine'
    notify('Rotina adicionada à sua biblioteca pessoal.')
  } catch (error) {
    console.error('Falha ao adicionar rotina da biblioteca:', error)
    notify('Não foi possível adicionar esta rotina.')
  }
}

async function startTraining(routine, session = null) {
  isStarting.value = true
  try {
    const activeSession = session || activeSessionFor(routine.id) || await startRoutineSession({ supabase, userId: userId.value, demo: isDemo.value, routine })
    currentRoutine.value = routine
    currentSession.value = activeSession
    completedExerciseIds.value = [...(activeSession.completed_exercise_ids || [])]
  } catch (error) {
    console.error('Falha ao iniciar sessão:', error)
    notify('Não foi possível iniciar este treinamento.')
  } finally {
    isStarting.value = false
  }
}

async function resumeFromHistory(session) {
  const routine = routines.value.find((item) => item.id === session.routine_id)
  if (!routine) {
    notify('Esta rotina não está mais disponível para continuar.')
    return
  }
  await startTraining(routine, session)
}

async function toggleExercise(exerciseId) {
  const next = completedExerciseIds.value.includes(exerciseId)
    ? completedExerciseIds.value.filter((id) => id !== exerciseId)
    : [...completedExerciseIds.value, exerciseId]
  completedExerciseIds.value = next
  isUpdatingProgress.value = true
  try {
    currentSession.value = await updateRoutineSession({
      supabase,
      userId: userId.value,
      demo: isDemo.value,
      session: currentSession.value,
      updates: { completed_exercise_ids: next, exercises_completed: next.length },
    })
    sessions.value = sessions.value.map((session) => session.id === currentSession.value.id ? currentSession.value : session)
  } catch (error) {
    console.error('Falha ao salvar progresso do exercício:', error)
    completedExerciseIds.value = [...(currentSession.value.completed_exercise_ids || [])]
    notify('Não foi possível salvar seu progresso agora.')
  } finally {
    isUpdatingProgress.value = false
  }
}

async function finishTraining() {
  const duration = Math.min(300, Math.max(1, Math.round((Date.now() - new Date(currentSession.value.started_at).getTime()) / 60000)))
  try {
    const finished = await finishRoutineSession({
      supabase,
      userId: userId.value,
      demo: isDemo.value,
      session: currentSession.value,
      durationMinutes: duration,
      completedExerciseIds: completedExerciseIds.value,
    })
    sessions.value = [finished, ...sessions.value.filter((session) => session.id !== finished.id)]
    const summaryRecorded = await recordTrainingSession(currentRoutine.value.name, duration)
    currentSession.value = null
    currentRoutine.value = null
    notify(summaryRecorded ? 'Treinamento concluído. Seu histórico foi atualizado.' : 'Treinamento concluído. O resumo geral não pôde ser sincronizado.')
  } catch (error) {
    console.error('Falha ao finalizar sessão:', error)
    notify('Não foi possível concluir o treinamento. Seu progresso foi mantido.')
  }
}

async function cancelTraining() {
  try {
    const cancelled = await cancelRoutineSession({ supabase, userId: userId.value, demo: isDemo.value, session: currentSession.value })
    sessions.value = sessions.value.map((session) => session.id === cancelled.id ? cancelled : session)
  } catch (error) {
    console.error('Falha ao cancelar sessão:', error)
  }
  currentSession.value = null
  currentRoutine.value = null
  notify('Sessão encerrada. Você pode iniciar a rotina novamente quando quiser.')
}

onMounted(loadData)
</script>

<template>
  <section class="routine-page">
    <div class="routine-intro panel">
      <div class="routine-intro-copy">
        <span class="panel-kicker">SEU PLANO DE PRÁTICA VOCAL</span>
        <h2>Treine com intenção,<br /><em>no seu ritmo.</em></h2>
        <p>Crie uma rotina que combine com seus objetivos e acompanhe cada sessão da sua jornada vocal.</p>
      </div>
      <div class="routine-intro-art" aria-hidden="true">
        <span class="routine-orbit orbit-large"></span><span class="routine-orbit orbit-small"></span>
        <span class="routine-intro-icon"><svg class="icon"><use href="#i-mic" /></svg></span>
        <span class="routine-sparkle sparkle-top">✦</span><span class="routine-sparkle sparkle-bottom">✧</span>
      </div>
      <div class="routine-intro-foot"><svg class="icon"><use href="#i-sparkles" /></svg> Consistência antes da intensidade</div>
    </div>

    <nav class="routine-tabs" aria-label="Seções de treinamento">
      <button v-for="section in sections" :key="section.id" type="button" :class="{ active: activeSection === section.id }" :aria-current="activeSection === section.id ? 'page' : undefined" @click="activeSection = section.id">
        <svg class="icon"><use :href="`#i-${section.icon}`" /></svg>{{ section.label }}
        <span v-if="section.id === 'mine'" class="routine-tab-count">{{ routines.length }}</span>
      </button>
    </nav>

    <div v-if="isLoading" class="panel routine-state"><span class="loading-spinner"></span><h3>Preparando suas rotinas</h3><p>Estamos carregando sua biblioteca de treinamento.</p></div>
    <div v-else-if="pageError && activeSection !== 'explore'" class="panel routine-state routine-error"><span class="state-icon"><svg class="icon"><use href="#i-refresh" /></svg></span><h3>Não conseguimos carregar esta área</h3><p>{{ pageError }}</p><button class="button button-primary" type="button" @click="loadData">Tentar novamente</button></div>

    <template v-else-if="activeSection === 'mine'">
      <div class="routine-section-heading">
        <div><span class="panel-kicker">SUA BIBLIOTECA PESSOAL</span><h3>Minhas rotinas</h3><p>Monte sequências simples e volte a elas sempre que quiser.</p></div>
        <button class="button button-primary" type="button" @click="openCreate()"><svg class="icon"><use href="#i-plus" /></svg> Criar rotina</button>
      </div>

      <div v-if="routines.length" class="routine-grid">
        <article v-for="routine in routines" :key="routine.id" class="panel routine-card" :class="{ 'routine-inactive': !routine.is_active }">
          <div class="routine-card-top">
            <span class="routine-goal-icon"><svg class="icon"><use :href="routine.goal === 'Respiração' ? '#i-wind' : routine.goal === 'Afinação' ? '#i-target' : routine.goal === 'Repertório' ? '#i-music' : '#i-mic'" /></svg></span>
            <span class="routine-status" :class="routine.is_active ? 'status-active' : 'status-paused'"><i></i>{{ routine.is_active ? 'Ativa' : 'Pausada' }}</span>
            <button class="icon-button routine-more" type="button" :aria-label="`Ver detalhes de ${routine.name}`" @click="selectedRoutine = routine"><svg class="icon"><use href="#i-arrow" /></svg></button>
          </div>
          <h4>{{ routine.name }}</h4>
          <p class="routine-card-description">{{ routine.description || 'Uma sequência de exercícios feita para você.' }}</p>
          <div class="routine-card-meta">
            <span><svg class="icon"><use href="#i-clock" /></svg>{{ routine.estimated_duration_minutes }} min</span>
            <span><svg class="icon"><use href="#i-activity" /></svg>{{ routine.exercises.length }} {{ routine.exercises.length === 1 ? 'exercício' : 'exercícios' }}</span>
            <span><svg class="icon"><use href="#i-check" /></svg>{{ completedCount(routine.id) }} {{ completedCount(routine.id) === 1 ? 'treino' : 'treinos' }}</span>
          </div>
          <div class="routine-card-bottom">
            <div class="routine-weekdays" :aria-label="`Frequência: ${(routine.frequency_days || []).length ? routine.frequency_days.map((day) => weekdays[day]?.full).join(', ') : 'sem dias definidos'}`">
              <span v-for="day in weekdays" :key="day.value" :class="{ selected: routine.frequency_days?.includes(day.value) }" :title="day.full">{{ day.short }}</span>
            </div>
            <span class="routine-card-goal">{{ routine.goal }}</span>
          </div>
          <div class="routine-card-actions">
            <button class="button button-primary routine-start" type="button" :disabled="isStarting || (!routine.is_active && !activeSessionFor(routine.id))" @click="startTraining(routine)">
              <svg class="icon"><use href="#i-play" /></svg>{{ activeSessionFor(routine.id) ? 'Continuar' : 'Iniciar treino' }}
            </button>
            <button class="icon-button" type="button" :aria-label="`Editar ${routine.name}`" title="Editar rotina" @click="openEdit(routine)"><svg class="icon"><use href="#i-pencil" /></svg></button>
            <button class="icon-button" type="button" :aria-label="routine.is_active ? 'Pausar rotina' : 'Ativar rotina'" :title="routine.is_active ? 'Pausar rotina' : 'Ativar rotina'" @click="toggleRoutine(routine)"><svg class="icon"><use :href="routine.is_active ? '#i-close' : '#i-check'" /></svg></button>
            <button class="icon-button routine-delete-button" type="button" :aria-label="`Excluir ${routine.name}`" title="Excluir rotina" @click="confirmDelete = routine"><svg class="icon"><use href="#i-trash" /></svg></button>
          </div>
        </article>
      </div>

      <div v-else class="panel routine-empty">
        <div class="empty-illustration"><span class="empty-note note-a">♪</span><span class="empty-note note-b">♫</span><span class="empty-circle"><svg class="icon"><use href="#i-mic" /></svg></span></div>
        <span class="panel-kicker">UM PASSO DE CADA VEZ</span><h3>Sua primeira rotina começa aqui</h3>
        <p>Reúna os exercícios que fazem sentido para sua voz e transforme sua prática em um hábito leve e possível.</p>
        <button class="button button-primary" type="button" @click="openCreate()"><svg class="icon"><use href="#i-plus" /></svg> Criar minha primeira rotina</button>
        <button class="text-button small routine-empty-link" type="button" @click="activeSection = 'explore'">Ou explore uma rotina pronta</button>
      </div>
    </template>

    <template v-else-if="activeSection === 'explore'">
      <div class="routine-section-heading explore-heading">
        <div><span class="panel-kicker">BIBLIOTECA PRAISEAPP</span><h3>Encontre sua próxima prática</h3><p>Rotinas de referência para diferentes objetivos e momentos da sua jornada.</p></div>
        <span class="library-source"><svg class="icon"><use href="#i-sparkles" /></svg> Curadoria PraiseApp</span>
      </div>
      <div class="routine-filters panel">
        <label class="routine-search"><svg class="icon"><use href="#i-search" /></svg><input v-model="searchTerm" type="search" placeholder="Buscar uma rotina..." aria-label="Buscar rotinas pelo nome" /></label>
        <label class="routine-filter"><span>Objetivo</span><select v-model="goalFilter"><option>Todos os objetivos</option><option v-for="goal in routineGoals" :key="goal">{{ goal }}</option></select></label>
        <label class="routine-filter"><span>Nível</span><select v-model="difficultyFilter"><option>Todos os níveis</option><option v-for="level in routineDifficulties" :key="level">{{ level }}</option></select></label>
      </div>
      <div v-if="visibleLibrary.length" class="routine-grid library-grid">
        <article v-for="routine in visibleLibrary" :key="routine.id" class="panel routine-card library-card">
          <div class="routine-card-top"><span class="routine-goal-icon library-icon"><svg class="icon"><use :href="routine.goal === 'Respiração' ? '#i-wind' : routine.goal === 'Afinação' ? '#i-target' : routine.goal === 'Repertório' ? '#i-music' : '#i-mic'" /></svg></span><span class="difficulty-pill" :class="`difficulty-${routine.difficulty.toLowerCase()}`">{{ routine.difficulty }}</span><button class="icon-button routine-more" type="button" :aria-label="`Ver detalhes de ${routine.name}`" @click="selectedRoutine = routine"><svg class="icon"><use href="#i-arrow" /></svg></button></div>
          <h4>{{ routine.name }}</h4><p class="routine-card-description">{{ routine.description }}</p>
          <div class="routine-card-meta"><span><svg class="icon"><use href="#i-clock" /></svg>{{ routine.estimated_duration_minutes }} min</span><span><svg class="icon"><use href="#i-activity" /></svg>{{ routine.exercises.length }} exercícios</span></div>
          <div class="library-author"><span class="avatar avatar-small">P</span><span><small>Criado por</small><b>{{ routine.author }}</b></span><span class="routine-card-goal">{{ routine.goal }}</span></div>
          <div class="routine-card-actions"><button class="button button-primary routine-start" type="button" @click="addToLibrary(routine)"><svg class="icon"><use href="#i-plus" /></svg> Adicionar à minha biblioteca</button><button class="icon-button" type="button" :aria-label="`Detalhes de ${routine.name}`" @click="selectedRoutine = routine"><svg class="icon"><use href="#i-arrow" /></svg></button></div>
        </article>
      </div>
      <div v-else class="panel routine-state"><span class="state-icon"><svg class="icon"><use href="#i-search" /></svg></span><h3>Nenhuma rotina encontrada</h3><p>Tente ajustar sua busca ou os filtros selecionados.</p><button class="text-button small" type="button" @click="searchTerm = ''; goalFilter = 'Todos os objetivos'; difficultyFilter = 'Todos os níveis'">Limpar filtros</button></div>
      <p class="library-note"><svg class="icon"><use href="#i-shield" /></svg> Esta biblioteca inicial usa exemplos editoriais PraiseApp. Rotinas de professores poderão ser incluídas quando a publicação estiver disponível.</p>
    </template>

    <template v-else>
      <div class="routine-section-heading history-heading"><div><span class="panel-kicker">SUA JORNADA VOCAL</span><h3>Histórico de treinamentos</h3><p>Cada sessão concluída ajuda você a enxergar o caminho percorrido.</p></div></div>
      <div class="routine-stats-grid">
        <article class="panel routine-stat-card"><span class="routine-stat-icon"><svg class="icon"><use href="#i-check" /></svg></span><span class="panel-kicker">TREINAMENTOS CONCLUÍDOS</span><strong>{{ completedSessions.length }}</strong><small>sessões registradas</small></article>
        <article class="panel routine-stat-card"><span class="routine-stat-icon stat-blue"><svg class="icon"><use href="#i-clock" /></svg></span><span class="panel-kicker">TEMPO DE PRÁTICA</span><strong>{{ totalTrainingMinutes }} <small>min</small></strong><small>tempo total em rotinas</small></article>
        <article class="panel routine-stat-card"><span class="routine-stat-icon stat-violet"><svg class="icon"><use href="#i-calendar" /></svg></span><span class="panel-kicker">FREQUÊNCIA · 7 DIAS</span><strong>{{ weeklyFrequency }} <small>{{ weeklyFrequency === 1 ? 'dia' : 'dias' }}</small></strong><small>com prática nesta semana</small></article>
        <article class="panel routine-stat-card"><span class="routine-stat-icon stat-orange"><svg class="icon"><use href="#i-flame" /></svg></span><span class="panel-kicker">SEQUÊNCIA ATUAL</span><strong>{{ currentStreak }} <small>{{ currentStreak === 1 ? 'dia' : 'dias' }}</small></strong><small>{{ currentStreak ? 'Continue no seu ritmo.' : 'Uma sessão inicia sua sequência.' }}</small></article>
      </div>

      <section class="panel activity-panel">
        <div class="routine-panel-heading"><div><span class="panel-kicker">RITMO DA SEMANA</span><h4>Minutos de prática</h4></div><span class="activity-period">Últimos 7 dias</span></div>
        <div class="weekly-bars" role="img" aria-label="Minutos de treinamento em cada um dos últimos sete dias">
          <div v-for="day in weeklyActivity" :key="day.key" class="weekly-bar-column" :title="`${day.minutes} minutos · ${day.count} ${day.count === 1 ? 'treino' : 'treinos'}`"><span class="weekly-bar-value">{{ day.minutes || '' }}</span><div class="weekly-bar-track"><span :style="{ height: `${day.minutes ? Math.max(10, day.minutes / maxWeeklyMinutes * 100) : 3}%` }" :class="{ 'bar-has-training': day.minutes }"></span></div><small>{{ day.label }}</small></div>
        </div>
      </section>

      <section class="panel routine-history-panel">
        <div class="routine-panel-heading"><div><span class="panel-kicker">SESSÕES</span><h4>Atividade recente</h4></div><span class="history-count">{{ sessions.length }} registros</span></div>
        <div v-if="orderedSessions.length" class="routine-history-list">
          <article v-for="session in orderedSessions" :key="session.id" class="routine-history-row">
            <span class="history-session-icon" :class="{ 'history-session-done': session.status === 'completed' }"><svg class="icon"><use :href="session.status === 'completed' ? '#i-check' : session.status === 'in_progress' ? '#i-play' : '#i-close'" /></svg></span>
            <div class="routine-history-main"><b>{{ session.routine_name }}</b><span>{{ formatDate(session.started_at, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) }}</span></div>
            <div class="routine-history-exercises"><b>{{ session.exercises_completed || 0 }}/{{ session.exercises_total || 0 }}</b><small>exercícios</small></div>
            <div class="routine-history-duration"><b>{{ session.actual_duration_minutes ? `${session.actual_duration_minutes} min` : '—' }}</b><small>duração</small></div>
            <span class="history-status" :class="`history-${session.status}`">{{ session.status === 'completed' ? 'Concluído' : session.status === 'in_progress' ? 'Em andamento' : 'Encerrado' }}</span>
            <button v-if="session.status === 'in_progress' && session.routine_id" class="text-button small" type="button" @click="resumeFromHistory(session)">Continuar</button>
          </article>
        </div>
        <div v-else class="routine-empty history-empty"><div class="empty-illustration"><span class="empty-circle"><svg class="icon"><use href="#i-activity" /></svg></span></div><span class="panel-kicker">TODA JORNADA COMEÇA COM UMA NOTA</span><h3>Seu histórico começa com o primeiro treino</h3><p>Inicie uma rotina e suas sessões concluídas aparecerão aqui junto com seu progresso.</p><button class="button button-primary" type="button" :disabled="!routines.length" @click="activeSection = routines.length ? 'mine' : 'explore'">{{ routines.length ? 'Ver minhas rotinas' : 'Explorar rotinas' }} <svg class="icon"><use href="#i-arrow" /></svg></button></div>
      </section>
    </template>

    <div v-if="showForm" class="routine-modal-backdrop" @click.self="showForm = false">
      <section class="routine-modal routine-form-modal" role="dialog" aria-modal="true" :aria-label="editingRoutineId ? 'Editar rotina' : 'Criar rotina'">
        <header class="routine-modal-header"><div><span class="panel-kicker">{{ editingRoutineId ? 'AJUSTE SEU PLANO' : 'NOVA ROTINA' }}</span><h3>{{ editingRoutineId ? 'Editar rotina' : 'Criar sua rotina' }}</h3></div><button class="icon-button" type="button" aria-label="Fechar" @click="showForm = false"><svg class="icon"><use href="#i-close" /></svg></button></header>
        <div class="routine-form-body">
          <label class="routine-field"><span>Nome da rotina</span><input v-model="formData.name" maxlength="100" placeholder="Ex.: Voz leve para começar" /></label>
          <label class="routine-field"><span>Descrição <small>(opcional)</small></span><textarea v-model="formData.description" maxlength="600" rows="2" placeholder="O que você quer trabalhar nesta rotina?" /></label>
          <div class="routine-field-grid"><label class="routine-field"><span>Objetivo principal</span><select v-model="formData.goal"><option v-for="goal in routineGoals" :key="goal">{{ goal }}</option></select></label><label class="routine-field"><span>Nível</span><select v-model="formData.difficulty"><option v-for="level in routineDifficulties" :key="level">{{ level }}</option></select></label><label class="routine-field"><span>Duração estimada</span><div class="routine-number-input"><input v-model.number="formData.estimated_duration_minutes" type="number" min="1" max="300" /><span>min</span></div></label></div>
          <fieldset class="routine-day-field"><legend>Frequência semanal <small>(opcional)</small></legend><div class="routine-day-options"><label v-for="day in weekdays" :key="day.value" :class="{ selected: formData.frequency_days.includes(day.value) }"><input v-model="formData.frequency_days" type="checkbox" :value="day.value" /><span>{{ day.short }}</span><small>{{ day.full }}</small></label></div></fieldset>
          <div class="routine-exercise-editor"><div class="routine-editor-heading"><div><span class="panel-kicker">SEQUÊNCIA</span><h4>Exercícios <small>({{ formData.exercises.length }})</small></h4></div><button class="text-button small" type="button" @click="addExercise"><svg class="icon"><use href="#i-plus" /></svg> Adicionar exercício</button></div>
            <article v-for="(exercise, index) in formData.exercises" :key="exercise.id || index" class="routine-exercise-edit-card"><div class="exercise-edit-title"><span>{{ String(index + 1).padStart(2, '0') }}</span><label class="routine-field"><span>Nome do exercício</span><input v-model="exercise.title" maxlength="100" placeholder="Ex.: Vibração de lábios" /></label><button class="icon-button" type="button" :aria-label="`Remover exercício ${index + 1}`" @click="removeExercise(index)"><svg class="icon"><use href="#i-trash" /></svg></button></div><label class="routine-field"><span>Orientações <small>(opcional)</small></span><textarea v-model="exercise.instructions" maxlength="500" rows="2" placeholder="Como realizar este exercício?" /></label><label class="routine-field exercise-minutes"><span>Tempo sugerido</span><div class="routine-number-input"><input v-model.number="exercise.estimated_minutes" type="number" min="1" max="300" /><span>min</span></div></label></article>
          </div>
          <p v-if="formError" class="routine-form-error" role="alert">{{ formError }}</p>
        </div>
        <footer class="routine-modal-footer"><button class="button button-secondary" type="button" @click="showForm = false">Cancelar</button><button class="button button-primary" type="button" :disabled="isSaving" @click="submitRoutine">{{ isSaving ? 'Salvando...' : editingRoutineId ? 'Salvar alterações' : 'Criar rotina' }}<svg v-if="!isSaving" class="icon"><use href="#i-check" /></svg></button></footer>
      </section>
    </div>

    <div v-if="selectedRoutine" class="routine-modal-backdrop" @click.self="selectedRoutine = null">
      <section class="routine-modal routine-detail-modal" role="dialog" aria-modal="true" :aria-label="`Detalhes de ${selectedRoutine.name}`">
        <header class="routine-modal-header"><div><span class="panel-kicker">DETALHES DA ROTINA</span><h3>{{ selectedRoutine.name }}</h3></div><button class="icon-button" type="button" aria-label="Fechar" @click="selectedRoutine = null"><svg class="icon"><use href="#i-close" /></svg></button></header>
        <p class="routine-detail-description">{{ selectedRoutine.description || 'Uma sequência para apoiar sua prática vocal.' }}</p>
        <div class="routine-detail-pills"><span><svg class="icon"><use href="#i-target" /></svg>{{ selectedRoutine.goal }}</span><span><svg class="icon"><use href="#i-clock" /></svg>{{ selectedRoutine.estimated_duration_minutes }} min</span><span v-if="selectedRoutine.difficulty"><svg class="icon"><use href="#i-star" /></svg>{{ selectedRoutine.difficulty }}</span><span v-if="selectedRoutine.author"><svg class="icon"><use href="#i-users" /></svg>{{ selectedRoutine.author }}</span><span v-else><svg class="icon"><use href="#i-calendar" /></svg>{{ selectedRoutine.frequency_days?.length ? selectedRoutine.frequency_days.map((day) => weekdays[day]?.short).join(' · ') : 'Dias flexíveis' }}</span></div>
        <div class="routine-detail-exercises"><div class="routine-editor-heading"><div><span class="panel-kicker">PASSO A PASSO</span><h4>{{ selectedRoutine.exercises.length }} {{ selectedRoutine.exercises.length === 1 ? 'exercício' : 'exercícios' }}</h4></div></div><article v-for="(exercise, index) in selectedRoutine.exercises" :key="exercise.id || index" class="routine-detail-exercise"><span>{{ String(index + 1).padStart(2, '0') }}</span><div><b>{{ exercise.title }}</b><p>{{ exercise.instructions || 'Realize o exercício com conforto, respeitando os limites da sua voz.' }}</p></div><small>{{ exercise.estimated_minutes }} min</small></article></div>
        <footer class="routine-modal-footer"><button class="button button-secondary" type="button" @click="selectedRoutine = null">Fechar</button><button v-if="selectedRoutine.author" class="button button-primary" type="button" @click="addToLibrary(selectedRoutine); selectedRoutine = null"><svg class="icon"><use href="#i-plus" /></svg> Adicionar à biblioteca</button><button v-else class="button button-primary" type="button" @click="editSelectedRoutine"><svg class="icon"><use href="#i-pencil" /></svg> Editar rotina</button></footer>
      </section>
    </div>

    <div v-if="confirmDelete" class="routine-modal-backdrop" @click.self="confirmDelete = null">
      <section class="routine-modal confirm-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-routine-title"><span class="confirm-icon"><svg class="icon"><use href="#i-trash" /></svg></span><h3 id="delete-routine-title">Excluir esta rotina?</h3><p><b>{{ confirmDelete.name }}</b> será removida da sua biblioteca. As sessões concluídas continuarão no histórico.</p><footer class="routine-modal-footer"><button class="button button-secondary" type="button" @click="confirmDelete = null">Manter rotina</button><button class="button button-danger" type="button" @click="deleteSelectedRoutine">Excluir rotina</button></footer></section>
    </div>

    <div v-if="currentSession && currentRoutine" class="routine-modal-backdrop training-backdrop">
      <section class="routine-modal active-training-modal" role="dialog" aria-modal="true" :aria-label="`Treinando ${currentRoutine.name}`">
        <header class="routine-modal-header"><div><span class="panel-kicker">SESSÃO EM ANDAMENTO</span><h3>{{ currentRoutine.name }}</h3><p>{{ currentRoutine.estimated_duration_minutes }} minutos estimados</p></div><button class="icon-button" type="button" aria-label="Sair da sessão" @click="currentSession = null; currentRoutine = null"><svg class="icon"><use href="#i-close" /></svg></button></header>
        <div class="training-progress-copy"><span>{{ completedExerciseIds.length }} de {{ currentExerciseCount }} exercícios</span><b>{{ currentProgress }}%</b></div><div class="training-progress-track"><span :style="{ width: `${currentProgress}%` }"></span></div>
        <div class="training-exercise-list"><button v-for="(exercise, index) in currentRoutine.exercises" :key="exercise.id || index" class="training-exercise-row" type="button" :disabled="isUpdatingProgress" :class="{ 'exercise-complete': completedExerciseIds.includes(exercise.id) }" @click="toggleExercise(exercise.id)"><span class="exercise-check"><svg class="icon"><use href="#i-check" /></svg></span><span class="training-exercise-copy"><b>{{ exercise.title }}</b><small>{{ exercise.instructions || 'Siga com leveza e mantenha a voz confortável.' }}</small></span><span class="training-exercise-time">{{ exercise.estimated_minutes }} min</span></button></div>
        <div class="training-gentle-note"><svg class="icon"><use href="#i-wind" /></svg><span>Se sentir desconforto, faça uma pausa e retome apenas quando estiver confortável.</span></div>
        <footer class="routine-modal-footer"><button class="text-button small" type="button" @click="cancelTraining">Encerrar sessão</button><button class="button button-primary" type="button" :disabled="isUpdatingProgress" @click="finishTraining"><svg class="icon"><use href="#i-check" /></svg> Concluir treino</button></footer>
      </section>
    </div>
  </section>
</template>

<style scoped>
.routine-page { display: flex; flex-direction: column; gap: 20px; color: var(--ink); }
.routine-intro { position: relative; display: flex; align-items: center; min-height: 222px; padding: 30px 36px; overflow: hidden; border: 0; background: linear-gradient(112deg, #275993 0%, #2c68aa 54%, #4484ce 100%); color: #fff; box-shadow: 0 15px 35px rgba(34, 88, 149, .15); }
.routine-intro::after { position: absolute; right: -85px; bottom: -230px; width: 420px; height: 420px; border: 1px solid rgba(228, 240, 255, .14); border-radius: 50%; box-shadow: 0 0 0 34px rgba(228, 240, 255, .035), 0 0 0 79px rgba(228, 240, 255, .025); content: ''; }
.routine-intro-copy { position: relative; z-index: 2; width: 65%; }
.routine-intro .panel-kicker { color: #b5d2f1; }
.routine-intro h2 { margin: 10px 0 8px; font: 800 27px/1.18 'Manrope', sans-serif; letter-spacing: -.8px; }
.routine-intro h2 em { color: #c8e3ff; font-style: normal; }
.routine-intro-copy p { max-width: 460px; margin: 0; color: #d2e3f7; font-size: 12px; line-height: 1.65; }
.routine-intro-art { position: absolute; top: 0; right: 4%; width: 270px; height: 100%; }
.routine-orbit { position: absolute; top: 50%; left: 50%; display: block; border: 1px solid rgba(226, 241, 255, .22); border-radius: 50%; transform: translate(-50%, -50%); }
.orbit-large { width: 186px; height: 186px; box-shadow: 0 0 0 16px rgba(231, 243, 255, .035), 0 0 0 38px rgba(231, 243, 255, .025); }
.orbit-small { width: 137px; height: 137px; border-style: dashed; border-color: rgba(226, 241, 255, .26); }
.routine-intro-icon { position: absolute; top: 50%; left: 50%; display: grid; place-items: center; width: 77px; height: 77px; color: #fff; border: 1px solid rgba(237, 247, 255, .38); border-radius: 24px; background: linear-gradient(145deg, rgba(224, 241, 255, .28), rgba(153, 197, 239, .17)); box-shadow: 0 12px 30px rgba(14, 48, 89, .18); transform: translate(-50%, -50%) rotate(-7deg); }
.routine-intro-icon .icon { width: 34px; height: 34px; }
.routine-sparkle { position: absolute; color: #d2e8ff; font-size: 21px; }.sparkle-top { top: 27px; right: 50px; }.sparkle-bottom { bottom: 25px; left: 35px; font-size: 24px; }
.routine-intro-foot { position: absolute; bottom: 17px; left: 36px; display: flex; align-items: center; gap: 7px; color: #d2e3f7; font-size: 9px; }.routine-intro-foot .icon { width: 14px; height: 14px; }
.routine-tabs { display: flex; align-items: center; gap: 5px; padding: 5px; border: 1px solid var(--line); border-radius: 12px; background: #fff; box-shadow: var(--shadow); }
.routine-tabs button { display: flex; align-items: center; gap: 9px; min-height: 40px; padding: 0 16px; color: #718096; border: 0; border-radius: 8px; background: transparent; cursor: pointer; font-size: 11px; font-weight: 700; transition: color .18s, background .18s; }
.routine-tabs button .icon { width: 16px; height: 16px; }.routine-tabs button.active { color: #2d69b5; background: #edf4fe; }.routine-tab-count { display: grid; place-items: center; min-width: 19px; height: 19px; padding: 0 5px; border-radius: 20px; background: rgba(57, 121, 222, .1); font-size: 9px; }
.routine-section-heading { display: flex; align-items: flex-end; justify-content: space-between; gap: 18px; margin: 3px 0 -3px; }
.routine-section-heading h3 { margin: 5px 0 4px; color: #233953; font: 800 18px/1.2 'Manrope', sans-serif; letter-spacing: -.45px; }.routine-section-heading p { margin: 0; color: var(--muted); font-size: 10px; line-height: 1.5; }
.routine-section-heading .button { flex-shrink: 0; min-height: 39px; font-size: 10px; }.routine-section-heading .button .icon { width: 15px; height: 15px; }
.routine-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }
.routine-card { min-width: 0; padding: 17px 17px 14px; border: 1px solid #e8edf4; border-radius: 13px; box-shadow: 0 5px 18px rgba(30, 59, 94, .035); transition: border-color .2s, box-shadow .2s, transform .2s; }.routine-card:hover { border-color: #d8e4f2; box-shadow: 0 10px 25px rgba(30, 59, 94, .07); transform: translateY(-2px); }.routine-inactive { opacity: .78; }
.routine-card-top { display: flex; align-items: center; gap: 8px; min-height: 36px; }.routine-goal-icon { display: grid; place-items: center; width: 34px; height: 34px; color: #4a80c3; border-radius: 10px; background: #edf4fd; }.routine-goal-icon .icon { width: 17px; height: 17px; }.routine-status { display: flex; align-items: center; gap: 5px; margin-left: auto; padding: 5px 8px; border-radius: 20px; font-size: 8px; font-weight: 700; }.routine-status i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; }.status-active { color: #308366; background: #edf8f3; }.status-paused { color: #8591a1; background: #f2f4f7; }.routine-more { width: 28px; height: 28px; }.routine-more .icon { width: 15px; height: 15px; }
.routine-card h4 { margin: 14px 0 6px; color: #203652; font: 800 13px/1.35 'Manrope', sans-serif; letter-spacing: -.15px; }.routine-card-description { min-height: 32px; margin: 0; color: #7d8b9c; font-size: 9px; line-height: 1.55; }
.routine-card-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 13px; padding: 12px 0; margin-top: 9px; border-top: 1px solid #f0f2f6; border-bottom: 1px solid #f0f2f6; }.routine-card-meta span { display: inline-flex; align-items: center; gap: 5px; color: #748297; font-size: 8px; }.routine-card-meta .icon { width: 13px; height: 13px; color: #8fa5bf; }
.routine-card-bottom { display: flex; align-items: center; justify-content: space-between; min-height: 40px; }.routine-weekdays { display: flex; gap: 4px; }.routine-weekdays span { display: grid; place-items: center; width: 20px; height: 20px; color: #9ca7b4; border-radius: 50%; background: #f3f5f8; font-size: 7px; font-weight: 700; }.routine-weekdays span.selected { color: #fff; background: #5790d5; }.routine-card-goal { padding: 5px 8px; color: #6483a8; border-radius: 20px; background: #f3f7fc; font-size: 8px; font-weight: 700; }
.routine-card-actions { display: flex; align-items: center; gap: 3px; padding-top: 10px; border-top: 1px solid #f0f2f6; }.routine-start { flex: 1; min-height: 35px; gap: 7px; padding: 0 9px; font-size: 9px; }.routine-start .icon { width: 14px; height: 14px; }.routine-card-actions > .icon-button { width: 31px; height: 31px; }.routine-card-actions > .icon-button .icon { width: 15px; height: 15px; }.routine-delete-button:hover { color: #bd5262; background: #fff0f1; }
.difficulty-pill { margin-left: auto; padding: 5px 8px; color: #6683a4; border-radius: 20px; background: #f0f5fc; font-size: 8px; font-weight: 700; }.difficulty-intermediário { color: #a07736; background: #fff7e8; }.difficulty-avançado { color: #8759a8; background: #f6effb; }.library-icon { color: #6e76bd; background: #f1f0fc; }.library-author { display: flex; align-items: center; gap: 7px; min-height: 47px; }.library-author .avatar { flex: 0 0 auto; background: #edf3fd; color: #5683ba; font-size: 9px; }.library-author > span:nth-child(2) { display: flex; flex-direction: column; gap: 2px; }.library-author small { color: #9aa6b4; font-size: 7px; }.library-author b { color: #566a83; font-size: 8px; }.library-author .routine-card-goal { margin-left: auto; }
.routine-empty, .routine-state { display: flex; align-items: center; flex-direction: column; justify-content: center; min-height: 295px; padding: 28px; border: 1px solid #edf1f6; text-align: center; }.routine-empty h3, .routine-state h3 { margin: 9px 0 5px; color: #29415f; font: 800 17px/1.3 'Manrope', sans-serif; }.routine-empty > p, .routine-state > p { max-width: 400px; margin: 0 0 16px; color: #8390a0; font-size: 10px; line-height: 1.65; }.routine-empty > .panel-kicker { margin-top: 9px; }.routine-empty .button { min-height: 38px; font-size: 9px; }.routine-empty-link { margin-top: 14px; }.empty-illustration { position: relative; display: grid; place-items: center; width: 105px; height: 82px; }.empty-circle { display: grid; place-items: center; width: 57px; height: 57px; color: #5087ca; border: 1px solid #d8e8fb; border-radius: 19px; background: linear-gradient(145deg, #f6faff, #e8f2fe); box-shadow: 0 8px 20px rgba(57, 121, 222, .11); transform: rotate(-7deg); }.empty-circle .icon { width: 26px; height: 26px; }.empty-note { position: absolute; color: #82a9d6; font: 22px Georgia, serif; }.note-a { top: 1px; right: 13px; transform: rotate(12deg); }.note-b { bottom: 8px; left: 9px; font-size: 19px; transform: rotate(-10deg); }
.library-source { display: inline-flex; align-items: center; gap: 6px; padding: 8px 10px; color: #6c85a3; border: 1px solid #e8eff7; border-radius: 8px; background: #fff; font-size: 8px; font-weight: 700; }.library-source .icon { width: 13px; height: 13px; color: #7095c1; }
.routine-filters { display: grid; grid-template-columns: minmax(180px, 1fr) 175px 160px; align-items: end; gap: 12px; padding: 12px; border: 1px solid #e9edf3; box-shadow: none; }.routine-search { display: flex; align-items: center; height: 39px; gap: 8px; padding: 0 11px; border: 1px solid #e5eaf0; border-radius: 8px; }.routine-search .icon { width: 15px; height: 15px; color: #95a5b7; }.routine-search input { width: 100%; height: 100%; color: #344b67; border: 0; outline: 0; background: transparent; font-size: 9px; }.routine-search input::placeholder { color: #a4afbc; }.routine-filter { display: flex; flex-direction: column; gap: 5px; color: #718096; font-size: 8px; font-weight: 700; }.routine-filter select, .routine-field select { width: 100%; height: 39px; padding: 0 10px; color: #455a73; border: 1px solid #e5eaf0; border-radius: 8px; outline-color: #a6c3e8; background: #fff; font-size: 9px; }.library-note { display: flex; align-items: flex-start; gap: 7px; margin: -5px 1px 0; color: #91a0b0; font-size: 8px; line-height: 1.6; }.library-note .icon { width: 13px; height: 13px; flex: 0 0 auto; color: #7f9cbe; }
.routine-stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }.routine-stat-card { position: relative; display: flex; min-height: 116px; flex-direction: column; align-items: flex-start; padding: 14px 15px 12px; border: 1px solid #e9edf3; }.routine-stat-icon { position: absolute; top: 13px; right: 13px; display: grid; place-items: center; width: 29px; height: 29px; color: #3d9673; border-radius: 9px; background: #eaf7f1; }.routine-stat-icon .icon { width: 15px; height: 15px; }.stat-blue { color: #4a80c3; background: #edf4fd; }.stat-violet { color: #7b70b7; background: #f2effb; }.stat-orange { color: #cc8953; background: #fff4e9; }.routine-stat-card .panel-kicker { max-width: 75%; font-size: 8px; }.routine-stat-card > strong { margin-top: 13px; color: #233953; font: 800 23px/1 'Manrope', sans-serif; letter-spacing: -.6px; }.routine-stat-card > strong small { color: #8593a4; font-size: 10px; letter-spacing: 0; }.routine-stat-card > small { margin-top: 5px; color: #8794a4; font-size: 8px; }
.activity-panel, .routine-history-panel { padding: 17px 18px 15px; border: 1px solid #e9edf3; }.routine-panel-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.routine-panel-heading h4 { margin: 4px 0 0; color: #31465f; font: 800 12px/1.3 'Manrope', sans-serif; }.activity-period, .history-count { padding: 6px 8px; color: #8492a3; border-radius: 6px; background: #f5f7fa; font-size: 8px; }.weekly-bars { display: flex; align-items: flex-end; justify-content: space-around; gap: 8px; height: 126px; padding: 14px 12px 0; }.weekly-bar-column { display: flex; width: 34px; height: 100%; flex-direction: column; align-items: center; justify-content: flex-end; gap: 5px; }.weekly-bar-value { height: 10px; color: #8291a2; font-size: 7px; }.weekly-bar-track { display: flex; align-items: flex-end; justify-content: center; width: 22px; height: 75px; overflow: hidden; border-radius: 6px 6px 3px 3px; background: #f2f5f8; }.weekly-bar-track > span { display: block; width: 100%; border-radius: 6px 6px 3px 3px; background: #dfeaf8; transition: height .25s ease; }.weekly-bar-track > span.bar-has-training { background: linear-gradient(180deg, #6fa3df, #4480c6); }.weekly-bar-column small { color: #9aa5b2; font-size: 7px; text-transform: capitalize; }
.routine-history-list { margin-top: 9px; }.routine-history-row { display: grid; grid-template-columns: 35px minmax(140px, 1fr) 75px 75px 95px auto; align-items: center; gap: 12px; min-height: 62px; border-top: 1px solid #f0f2f5; }.history-session-icon { display: grid; place-items: center; width: 30px; height: 30px; color: #9b8791; border-radius: 9px; background: #f5f2f4; }.history-session-icon .icon { width: 15px; height: 15px; }.history-session-done { color: #39856a; background: #eaf7f1; }.routine-history-main, .routine-history-exercises, .routine-history-duration { display: flex; min-width: 0; flex-direction: column; gap: 4px; }.routine-history-main b { overflow: hidden; color: #354a63; font-size: 9px; text-overflow: ellipsis; white-space: nowrap; }.routine-history-main span, .routine-history-exercises small, .routine-history-duration small { color: #929eac; font-size: 7px; }.routine-history-exercises b, .routine-history-duration b { color: #65768b; font-size: 8px; }.history-status { padding: 6px 8px; border-radius: 20px; text-align: center; font-size: 7px; font-weight: 700; white-space: nowrap; }.history-completed { color: #358066; background: #edf8f3; }.history-in_progress { color: #ad7c35; background: #fff6e8; }.history-cancelled { color: #8994a2; background: #f2f4f7; }.routine-history-row > .text-button { font-size: 8px; }.history-empty { min-height: 260px; padding: 20px 12px 12px; border: 0; box-shadow: none; }.history-empty .empty-illustration { height: 70px; }
.routine-error .state-icon, .routine-state > .state-icon { display: grid; place-items: center; width: 42px; height: 42px; color: #5486c1; border-radius: 13px; background: #eff5fd; }.routine-state > .state-icon .icon { width: 20px; height: 20px; }
.routine-modal-backdrop { position: fixed; z-index: 30; inset: 0; display: flex; align-items: center; justify-content: center; padding: 24px; overflow-y: auto; background: rgba(17, 35, 58, .48); backdrop-filter: blur(4px); }.routine-modal { width: min(100%, 560px); max-height: min(90vh, 780px); overflow-y: auto; border: 1px solid rgba(255, 255, 255, .8); border-radius: 17px; background: #fff; box-shadow: 0 24px 70px rgba(18, 39, 67, .22); }.routine-form-modal { width: min(100%, 680px); }.routine-modal-header { position: sticky; z-index: 2; top: 0; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 20px 22px 14px; border-bottom: 1px solid #eef1f5; background: rgba(255, 255, 255, .97); }.routine-modal-header h3 { margin: 5px 0 0; color: #253d59; font: 800 18px/1.25 'Manrope', sans-serif; }.routine-modal-header p { margin: 5px 0 0; color: #8793a3; font-size: 9px; }.routine-form-body { display: flex; flex-direction: column; gap: 13px; padding: 17px 22px 8px; }.routine-field { display: flex; min-width: 0; flex-direction: column; gap: 6px; color: #52657c; font-size: 9px; font-weight: 700; }.routine-field small, .routine-day-field legend small { color: #99a5b3; font-size: 8px; font-weight: 400; }.routine-field input, .routine-field textarea { width: 100%; min-height: 37px; padding: 9px 10px; color: #344a64; border: 1px solid #e3e9f0; border-radius: 8px; outline-color: #a6c3e8; background: #fff; font-size: 9px; resize: vertical; }.routine-field textarea { min-height: 57px; line-height: 1.5; }.routine-field input::placeholder, .routine-field textarea::placeholder { color: #adb7c3; }.routine-field-grid { display: grid; grid-template-columns: 1.15fr 1fr .8fr; gap: 11px; }.routine-number-input { display: flex; align-items: center; height: 37px; overflow: hidden; border: 1px solid #e3e9f0; border-radius: 8px; }.routine-number-input input { height: 100%; min-height: 0; border: 0; border-radius: 0; }.routine-number-input > span { padding: 0 10px; color: #8996a6; font-size: 8px; }.routine-day-field { min-width: 0; padding: 0; margin: 0; border: 0; }.routine-day-field legend { margin-bottom: 8px; color: #52657c; font-size: 9px; font-weight: 700; }.routine-day-options { display: flex; gap: 8px; }.routine-day-options label { position: relative; display: grid; place-items: center; width: 34px; height: 34px; color: #8290a1; border: 1px solid #e5eaf0; border-radius: 50%; background: #fff; cursor: pointer; font-size: 9px; font-weight: 700; }.routine-day-options input { position: absolute; width: 1px; height: 1px; opacity: 0; }.routine-day-options label.selected { color: #fff; border-color: #4b83c7; background: #4b83c7; box-shadow: 0 4px 10px rgba(57, 121, 222, .15); }.routine-day-options label:focus-within { outline: 3px solid rgba(57, 121, 222, .2); outline-offset: 2px; }.routine-day-options label small { position: absolute; top: 39px; display: none; color: #7f8c9b; font-size: 7px; font-weight: 400; }.routine-day-options label:hover small { display: block; }
.routine-exercise-editor { display: flex; flex-direction: column; gap: 9px; padding-top: 6px; }.routine-editor-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; }.routine-editor-heading h4 { margin: 4px 0 0; color: #364b65; font: 800 11px/1.3 'Manrope', sans-serif; }.routine-editor-heading h4 small { color: #8b98a7; font-size: 8px; }.routine-editor-heading > .text-button { display: inline-flex; align-items: center; gap: 4px; font-size: 8px; }.routine-editor-heading > .text-button .icon { width: 13px; height: 13px; }.routine-exercise-edit-card { display: grid; grid-template-columns: 1fr 92px; gap: 9px 11px; padding: 11px; border: 1px solid #e9edf3; border-radius: 10px; background: #fbfcfe; }.exercise-edit-title { display: flex; align-items: flex-end; gap: 7px; grid-column: 1 / -1; }.exercise-edit-title > span { display: grid; flex: 0 0 auto; place-items: center; width: 24px; height: 24px; margin-bottom: 6px; color: #5f87b5; border-radius: 7px; background: #edf4fc; font-size: 8px; font-weight: 700; }.exercise-edit-title .routine-field { flex: 1; }.exercise-edit-title .icon-button { flex: 0 0 auto; margin-bottom: 2px; }.exercise-minutes { grid-column: 2; grid-row: 2; }.routine-form-error { margin: 0; color: #b54654; font-size: 9px; }.routine-modal-footer { position: sticky; bottom: 0; display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 13px 22px 17px; border-top: 1px solid #eef1f5; background: rgba(255, 255, 255, .97); }.routine-modal-footer .button { min-height: 37px; font-size: 9px; }.routine-modal-footer .button .icon { width: 14px; height: 14px; }.button-danger { color: #fff; border: 0; border-radius: 10px; background: #c45161; cursor: pointer; font-weight: 700; }.button-danger:hover { background: #aa3e50; }
.routine-detail-description { margin: 15px 22px 0; color: #718096; font-size: 10px; line-height: 1.65; }.routine-detail-pills { display: flex; flex-wrap: wrap; gap: 7px; padding: 13px 22px 15px; }.routine-detail-pills span { display: inline-flex; align-items: center; gap: 5px; padding: 7px 9px; color: #617994; border-radius: 7px; background: #f3f7fc; font-size: 8px; font-weight: 700; }.routine-detail-pills .icon { width: 13px; height: 13px; color: #7296be; }.routine-detail-exercises { padding: 14px 22px 6px; border-top: 1px solid #edf0f4; }.routine-detail-exercise { display: grid; grid-template-columns: 26px 1fr auto; align-items: start; gap: 10px; padding: 12px 0; border-top: 1px solid #f0f2f5; }.routine-detail-exercise:first-of-type { margin-top: 9px; }.routine-detail-exercise > span { display: grid; place-items: center; width: 25px; height: 25px; color: #5983b2; border-radius: 8px; background: #edf4fc; font-size: 8px; font-weight: 700; }.routine-detail-exercise > div b { color: #405570; font-size: 9px; }.routine-detail-exercise > div p { margin: 4px 0 0; color: #8a97a6; font-size: 8px; line-height: 1.5; }.routine-detail-exercise > small { color: #8794a3; font-size: 8px; white-space: nowrap; }.confirm-modal { width: min(100%, 390px); padding-top: 24px; text-align: center; }.confirm-icon { display: grid; place-items: center; width: 44px; height: 44px; margin: 0 auto; color: #b5505d; border-radius: 13px; background: #fff0f1; }.confirm-icon .icon { width: 20px; height: 20px; }.confirm-modal h3 { margin: 13px 18px 6px; color: #30445e; font: 800 15px/1.3 'Manrope', sans-serif; }.confirm-modal > p { max-width: 310px; margin: 0 auto 16px; color: #8290a0; font-size: 9px; line-height: 1.6; }.confirm-modal > p b { color: #5a6d84; }.confirm-modal .routine-modal-footer { justify-content: center; }
.training-backdrop { z-index: 35; }.active-training-modal { width: min(100%, 590px); }.training-progress-copy { display: flex; justify-content: space-between; padding: 15px 22px 7px; color: #7c8a9b; font-size: 8px; }.training-progress-copy b { color: #5081ba; }.training-progress-track { height: 5px; margin: 0 22px 12px; overflow: hidden; border-radius: 10px; background: #edf1f6; }.training-progress-track > span { display: block; height: 100%; border-radius: inherit; background: linear-gradient(90deg, #79a8df, #3979de); transition: width .2s; }.training-exercise-list { padding: 0 22px; }.training-exercise-row { display: flex; align-items: center; gap: 10px; width: 100%; padding: 12px 0; border: 0; border-top: 1px solid #f0f2f5; background: #fff; cursor: pointer; text-align: left; }.exercise-check { display: grid; flex: 0 0 auto; place-items: center; width: 22px; height: 22px; color: transparent; border: 1px solid #d9e1ea; border-radius: 7px; }.exercise-check .icon { width: 13px; height: 13px; }.exercise-complete .exercise-check { color: #fff; border-color: #4b9a78; background: #4b9a78; }.training-exercise-copy { display: flex; min-width: 0; flex: 1; flex-direction: column; gap: 4px; }.training-exercise-copy b { color: #405670; font-size: 9px; }.training-exercise-copy small { color: #8b97a5; font-size: 8px; line-height: 1.5; }.exercise-complete .training-exercise-copy b { color: #85928e; text-decoration: line-through; }.training-exercise-time { color: #8795a5; font-size: 8px; white-space: nowrap; }.training-gentle-note { display: flex; align-items: flex-start; gap: 8px; margin: 8px 22px 2px; padding: 10px; color: #71849b; border-radius: 8px; background: #f3f7fc; font-size: 8px; line-height: 1.5; }.training-gentle-note .icon { width: 14px; height: 14px; flex: 0 0 auto; color: #628cbb; }.active-training-modal > .routine-modal-footer { justify-content: space-between; }.active-training-modal > .routine-modal-footer .text-button { color: #8591a0; }
@media (max-width: 1000px) { .routine-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }.routine-intro-art { right: 0; opacity: .8; }.routine-stats-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 700px) { .routine-page { gap: 13px; }.routine-intro { min-height: 201px; padding: 22px 20px 37px; }.routine-intro-copy { width: 78%; }.routine-intro h2 { font-size: 21px; }.routine-intro-copy p { max-width: 330px; font-size: 9px; }.routine-intro-art { right: -60px; transform: scale(.75); opacity: .5; }.routine-intro-foot { bottom: 12px; left: 20px; font-size: 8px; }.routine-tabs { gap: 2px; padding: 4px; }.routine-tabs button { flex: 1; justify-content: center; gap: 5px; min-height: 38px; padding: 0 5px; font-size: 8px; }.routine-tabs button .icon { width: 14px; height: 14px; }.routine-tab-count { min-width: 16px; height: 16px; padding: 0 3px; font-size: 7px; }.routine-section-heading { align-items: flex-start; }.routine-section-heading h3 { font-size: 15px; }.routine-section-heading p { max-width: 290px; font-size: 8px; }.routine-section-heading .button { min-height: 34px; gap: 5px; padding: 0 9px; font-size: 8px; }.routine-grid { gap: 9px; }.routine-card { padding: 12px 11px 10px; }.routine-card h4 { margin-top: 10px; font-size: 11px; }.routine-card-description { min-height: 38px; font-size: 8px; }.routine-card-meta { gap: 6px 9px; padding: 9px 0; }.routine-card-meta span { gap: 3px; font-size: 7px; }.routine-card-meta .icon { width: 11px; height: 11px; }.routine-weekdays { gap: 2px; }.routine-weekdays span { width: 17px; height: 17px; font-size: 6px; }.routine-card-goal { padding: 4px 6px; font-size: 7px; }.routine-card-actions { gap: 1px; padding-top: 7px; }.routine-start { min-height: 31px; gap: 4px; padding: 0 6px; font-size: 7px; }.routine-card-actions > .icon-button { width: 26px; height: 28px; }.routine-card-actions > .icon-button .icon { width: 13px; height: 13px; }.routine-status { gap: 4px; padding: 4px 6px; font-size: 7px; }.routine-goal-icon { width: 29px; height: 29px; }.routine-goal-icon .icon { width: 15px; height: 15px; }.routine-more { width: 24px; height: 24px; }.routine-filters { grid-template-columns: 1fr 1fr; gap: 8px; padding: 9px; }.routine-search { grid-column: 1 / -1; height: 35px; }.routine-filter select { height: 35px; }.library-source { display: none; }.routine-stats-grid { gap: 7px; }.routine-stat-card { min-height: 101px; padding: 11px 10px; }.routine-stat-icon { top: 9px; right: 9px; width: 24px; height: 24px; }.routine-stat-icon .icon { width: 13px; height: 13px; }.routine-stat-card .panel-kicker { max-width: 74%; font-size: 6px; line-height: 1.4; }.routine-stat-card > strong { margin-top: 13px; font-size: 19px; }.routine-stat-card > strong small { font-size: 8px; }.routine-stat-card > small { font-size: 7px; }.activity-panel, .routine-history-panel { padding: 13px 11px 11px; }.weekly-bars { height: 110px; padding-right: 0; padding-left: 0; }.weekly-bar-track { width: 18px; height: 62px; }.routine-history-row { grid-template-columns: 27px minmax(0, 1fr) 47px 52px; gap: 7px; min-height: 57px; }.history-session-icon { width: 25px; height: 25px; }.routine-history-exercises { display: none; }.routine-history-main b { font-size: 8px; }.routine-history-main span, .routine-history-duration small { font-size: 6px; }.routine-history-duration b { font-size: 7px; }.history-status { grid-column: 2; justify-self: start; margin-top: -8px; padding: 4px 6px; font-size: 6px; }.routine-history-row > .text-button { grid-column: 4; grid-row: 1; font-size: 7px; }.routine-empty, .routine-state { min-height: 255px; padding: 20px 13px; }.routine-empty h3, .routine-state h3 { font-size: 14px; }.routine-empty > p, .routine-state > p { font-size: 8px; }.routine-modal-backdrop { align-items: flex-end; padding: 10px; }.routine-modal { max-height: 92vh; border-radius: 16px 16px 12px 12px; }.routine-modal-header { padding: 17px 15px 12px; }.routine-modal-header h3 { font-size: 15px; }.routine-form-body { gap: 11px; padding: 13px 15px 7px; }.routine-field-grid { grid-template-columns: 1fr 1fr; }.routine-field-grid .routine-field:first-child { grid-column: 1 / -1; }.routine-day-options { justify-content: space-between; gap: 4px; }.routine-day-options label { width: 31px; height: 31px; }.routine-exercise-edit-card { grid-template-columns: 1fr 78px; padding: 8px; }.routine-modal-footer { padding: 11px 15px 14px; }.routine-detail-description { margin-right: 15px; margin-left: 15px; }.routine-detail-pills { gap: 5px; padding-right: 15px; padding-left: 15px; }.routine-detail-exercises { padding-right: 15px; padding-left: 15px; }.confirm-modal { align-self: center; border-radius: 16px; }.confirm-modal .routine-modal-footer { padding-right: 10px; padding-left: 10px; }.confirm-modal .button { padding: 0 10px; font-size: 8px; }.training-progress-copy { padding-right: 15px; padding-left: 15px; }.training-progress-track { margin-right: 15px; margin-left: 15px; }.training-exercise-list { padding: 0 15px; }.training-gentle-note { margin-right: 15px; margin-left: 15px; }.training-exercise-copy small { font-size: 7px; } }
@media (max-width: 390px) { .routine-grid { grid-template-columns: 1fr; }.routine-card-description { min-height: 0; }.routine-intro-copy { width: 86%; }.routine-intro-art { right: -93px; }.routine-history-row { grid-template-columns: 25px minmax(0, 1fr) 45px; }.routine-history-duration { display: none; }.routine-history-row > .text-button { grid-column: 3; }.routine-history-row .history-status { grid-column: 2; } }
</style>
