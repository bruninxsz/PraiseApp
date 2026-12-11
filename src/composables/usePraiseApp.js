
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { supabase } from '../lib/supabase'

export function usePraiseApp() {
const route = useRoute()
const router = useRouter()
const activePage = computed(() => String(route.name || 'dashboard'))
const user = ref(null)
const authReady = ref(false)
const authMode = ref('login')
const authName = ref('')
const authEmail = ref('')
const authPassword = ref('')
const authError = ref('')
const authNotice = ref('')
const authLoading = ref(false)
const isLoading = ref(false)
const toast = ref('')
const isAdmin = ref(false)
const sessions = ref([])
const posts = ref([])
const selectedVoice = ref('Soprano')
const showTrainingForm = ref(false)
const trainingType = ref('Técnica vocal')
const trainingDuration = ref(20)
const trainingPhoto = ref(null)
const trainingPhotoPreview = ref('')
const trainingSaving = ref(false)
const coverTitle = ref('')
const coverUrl = ref('')
const coverComposer = ref(false)
const commentDrafts = ref({})
const openComments = ref({})
const coverSaving = ref(false)

const navItems = [
  { id: 'dashboard', label: 'Visão geral', icon: 'grid' },
  { id: 'ranking', label: 'Ranking', icon: 'trophy' },
  { id: 'train', label: 'Treinar', icon: 'activity' },
  { id: 'routines', label: 'Rotinas', icon: 'calendar' },
  { id: 'warmup', label: 'Aquecer voz', icon: 'mic' },
  { id: 'covers', label: 'Covers', icon: 'play' },
]

const pageTitles = {
  dashboard: ['Visão geral', 'Seu progresso, no seu ritmo.'],
  ranking: ['Ranking', 'Acompanhe sua evolução e celebre cada passo.'],
  train: ['Treinar', 'Cada sessão é mais um passo na sua evolução.'],
  routines: ['Treinamento', 'Organize suas rotinas e acompanhe cada sessão.'],
  warmup: ['Aquecer voz', 'Prepare sua voz com exercícios para o seu registro.'],
  covers: ['Covers', 'Compartilhe sua voz e acompanhe a comunidade.'],
  admin: ['Administração', 'Gerencie contas e acompanhe a atividade dos usuários.'],
}

const trainingOptions = ['Técnica vocal', 'Respiração', 'Afinação', 'Repertório', 'Aquecimento', 'Outro']
const voiceTypes = [
  { name: 'Baixo', range: 'E2 – E4', detail: 'Graves com apoio e ressonância', color: 'voice-blue' },
  { name: 'Barítono', range: 'A2 – A4', detail: 'Equilíbrio entre graves e médios', color: 'voice-sky' },
  { name: 'Tenor', range: 'C3 – C5', detail: 'Agilidade e projeção nos agudos', color: 'voice-indigo' },
  { name: 'Contralto', range: 'F3 – F5', detail: 'Conforto e ressonância nos graves', color: 'voice-violet' },
  { name: 'Mezzo-soprano', range: 'A3 – A5', detail: 'Flexibilidade e conexão de registros', color: 'voice-rose' },
  { name: 'Soprano', range: 'C4 – C6', detail: 'Leveza e controle nos agudos', color: 'voice-teal' },
]

const currentName = computed(() => user.value?.user_metadata?.display_name || user.value?.email?.split('@')[0] || 'Cantor(a)')
const initials = computed(() => currentName.value.split(/[ ._-]/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase())
const todayLabel = new Intl.DateTimeFormat('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date())
const lastSevenDays = computed(() => {
  const days = []
  for (let offset = 6; offset >= 0; offset -= 1) {
    const date = new Date()
    date.setHours(0, 0, 0, 0)
    date.setDate(date.getDate() - offset)
    const key = date.toISOString().slice(0, 10)
    const daySessions = sessions.value.filter((item) => dateKey(item.created_at) === key)
    const minutes = daySessions.reduce((sum, item) => sum + Number(item.duration_minutes || 0), 0)
    const points = daySessions.reduce((sum, item) => sum + Number(item.points || 0), 0)
    days.push({ key, label: new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }).format(date).replace('.', ''), minutes, points })
  }
  return days
})
const weekSessionCount = computed(() => sessions.value.filter((item) => withinDays(item.created_at, 7)).length)
const weekScore = computed(() => sessions.value.filter((item) => withinDays(item.created_at, 7)).reduce((sum, item) => sum + Number(item.points || 0), 0))
const monthScore = computed(() => sessions.value.filter((item) => withinDays(item.created_at, 30)).reduce((sum, item) => sum + Number(item.points || 0), 0))
const totalScore = computed(() => sessions.value.reduce((sum, item) => sum + Number(item.points || 0), 0))
const weekMinutes = computed(() => lastSevenDays.value.reduce((sum, day) => sum + day.minutes, 0))
const streak = computed(() => {
  const practicedDays = new Set(sessions.value.map((item) => dateKey(item.created_at)))
  let count = 0
  const cursor = new Date()
  cursor.setHours(0, 0, 0, 0)
  if (!practicedDays.has(cursor.toISOString().slice(0, 10))) cursor.setDate(cursor.getDate() - 1)
  while (practicedDays.has(cursor.toISOString().slice(0, 10))) {
    count += 1
    cursor.setDate(cursor.getDate() - 1)
  }
  return count
})
const suggestedTraining = computed(() => {
  const latest = [...sessions.value].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))[0]
  if (!latest) return { title: 'Comece pelo aquecimento', text: 'Prepare a voz por alguns minutos antes do seu próximo treino.', type: 'Aquecimento', icon: 'sparkles' }
  const next = {
    'Técnica vocal': { title: 'Um pouco de afinação', text: 'Exercícios de percepção ajudam a firmar o que você praticou.', type: 'Afinação', icon: 'target' },
    Respiração: { title: 'Hora de trabalhar a técnica', text: 'Leve seu apoio respiratório para exercícios de emissão.', type: 'Técnica vocal', icon: 'activity' },
    Afinação: { title: 'Explore seu repertório', text: 'Aplique sua percepção musical em uma canção que você gosta.', type: 'Repertório', icon: 'music' },
    Repertório: { title: 'Volte ao básico com leveza', text: 'Uma sessão curta de respiração ajuda a manter a consistência.', type: 'Respiração', icon: 'wind' },
    Aquecimento: { title: 'Experimente uma nova técnica', text: 'Seu aquecimento está em dia. Que tal trabalhar a emissão?', type: 'Técnica vocal', icon: 'mic' },
    Outro: { title: 'Pratique com intenção', text: 'Escolha uma habilidade para desenvolver hoje.', type: 'Técnica vocal', icon: 'sparkles' },
  }
  return next[latest.training_type] || next.Outro
})
const maxChartMinutes = computed(() => Math.max(25, ...lastSevenDays.value.map((day) => day.minutes)))
const maxChartPoints = computed(() => Math.max(30, ...lastSevenDays.value.map((day) => day.points)))
const recentSessions = computed(() => [...sessions.value].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 4))
const selectedVoiceInfo = computed(() => voiceTypes.find((voice) => voice.name === selectedVoice.value) || voiceTypes[5])

let authSubscription
let toastTimeout

function dateKey(value) {
  if (!value) return ''
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function withinDays(value, days) {
  const date = new Date(value)
  const cutoff = new Date()
  cutoff.setHours(0, 0, 0, 0)
  cutoff.setDate(cutoff.getDate() - (days - 1))
  return date >= cutoff && date <= new Date()
}

function notify(message) {
  toast.value = message
  clearTimeout(toastTimeout)
  toastTimeout = setTimeout(() => { toast.value = '' }, 3400)
}

async function sendPasswordReset() {
  authError.value = ''
  authNotice.value = ''
  if (!authEmail.value.trim()) {
    authError.value = 'Informe seu e-mail para receber o link de recuperação.'
    return
  }
  if (!supabase) {
    authNotice.value = 'Configure o Supabase para recuperar o acesso à sua conta.'
    return
  }
  authLoading.value = true
  const { error } = await supabase.auth.resetPasswordForEmail(authEmail.value.trim())
  authLoading.value = false
  if (error) authError.value = error.message
  else authNotice.value = 'Se este e-mail estiver cadastrado, você receberá um link de recuperação.'
}

function makeDemoSessions() {
  return [
    { id: 'demo-1', training_type: 'Técnica vocal', duration_minutes: 22, points: 20, created_at: atDayOffset(0, 9) },
    { id: 'demo-2', training_type: 'Afinação', duration_minutes: 18, points: 15, created_at: atDayOffset(1, 18) },
    { id: 'demo-3', training_type: 'Respiração', duration_minutes: 15, points: 15, created_at: atDayOffset(2, 8) },
    { id: 'demo-4', training_type: 'Repertório', duration_minutes: 30, points: 25, created_at: atDayOffset(4, 19) },
    { id: 'demo-5', training_type: 'Técnica vocal', duration_minutes: 20, points: 20, created_at: atDayOffset(6, 10) },
    { id: 'demo-6', training_type: 'Aquecimento', duration_minutes: 12, points: 10, created_at: atDayOffset(9, 18) },
    { id: 'demo-7', training_type: 'Afinação', duration_minutes: 25, points: 20, created_at: atDayOffset(12, 17) },
  ]
}

function atDayOffset(offset, hour = 12) {
  const date = new Date()
  date.setDate(date.getDate() - offset)
  date.setHours(hour, 0, 0, 0)
  return date.toISOString()
}

function makeDemoPosts() {
  return [
    {
      id: 'cover-demo-1', title: 'Oceans (Where Feet May Fail)', video_url: 'https://www.youtube.com/results?search_query=Oceans+Where+Feet+May+Fail+cover',
      created_at: atDayOffset(0, 8), user_id: 'demo-community-1', display_name: 'Ana Clara',
      cover_likes: [{ id: 'like-1', user_id: 'demo-community-2' }, { id: 'like-2', user_id: 'demo-community-3' }],
      cover_comments: [{ id: 'comment-1', body: 'Que interpretação linda! ✨', created_at: atDayOffset(0, 10), display_name: 'João Pedro' }],
    },
    {
      id: 'cover-demo-2', title: 'Lugar Secreto — Gabriela Rocha', video_url: 'https://www.youtube.com/results?search_query=Lugar+Secreto+Gabriela+Rocha+cover',
      created_at: atDayOffset(1, 15), user_id: 'demo-community-2', display_name: 'Mariana Costa',
      cover_likes: [{ id: 'like-3', user_id: 'demo-community-1' }, { id: 'like-4', user_id: 'demo-community-3' }, { id: 'like-5', user_id: 'demo-community-4' }],
      cover_comments: [{ id: 'comment-2', body: 'Adorei a escolha da música!', created_at: atDayOffset(0, 11), display_name: 'Ana Clara' }],
    },
    {
      id: 'cover-demo-3', title: 'Bondade de Deus — Isaías Saad', video_url: 'https://www.youtube.com/results?search_query=Bondade+de+Deus+Isaias+Saad+cover',
      created_at: atDayOffset(3, 11), user_id: 'demo-community-3', display_name: 'João Pedro', cover_likes: [], cover_comments: [],
    },
  ]
}

function loadDemoData() {
  try {
    const saved = JSON.parse(localStorage.getItem('praiseapp-demo-data') || 'null')
    sessions.value = Array.isArray(saved?.sessions) ? saved.sessions : makeDemoSessions()
    posts.value = Array.isArray(saved?.posts) ? saved.posts : makeDemoPosts()
    persistDemoData()
  } catch {
    sessions.value = makeDemoSessions()
    posts.value = makeDemoPosts()
  }
}

function persistDemoData() {
  if (!supabase && user.value) {
    try { localStorage.setItem('praiseapp-demo-data', JSON.stringify({ sessions: sessions.value, posts: posts.value })) }
    catch { notify('O armazenamento do navegador está cheio. Remova algumas fotos ou dados locais.') }
  }
}

async function compressPhoto(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return canvas.toDataURL('image/jpeg', 0.78)
}

async function loadCloudData() {
  if (!supabase || !user.value) return
  isLoading.value = true
  const [sessionResult, postResult, profileResult] = await Promise.all([
    supabase.from('training_sessions').select('*').order('created_at', { ascending: false }),
    supabase.from('cover_posts').select('id,user_id,title,video_url,created_at,profile:profiles(display_name),cover_comments(id,body,created_at,user_id,profile:profiles(display_name)),cover_likes(id,user_id)').order('created_at', { ascending: false }),
    supabase.from('profiles').select('role').eq('id', user.value.id).maybeSingle(),
  ])
  isAdmin.value = !profileResult.error && profileResult.data?.role === 'admin'
  if (sessionResult.error) notify('Não foi possível carregar seus treinos. Confira a configuração do banco.')
  else {
    const cloudSessions = sessionResult.data || []
    const photoPaths = [...new Set(cloudSessions.map((session) => session.photo_url).filter((path) => path && !path.startsWith('http')))]
    let signedPhotoUrls = {}
    if (photoPaths.length) {
      const signed = await supabase.storage.from('training-photos').createSignedUrls(photoPaths, 60 * 60 * 24 * 7)
      if (!signed.error) signedPhotoUrls = Object.fromEntries((signed.data || []).map((photo) => [photo.path, photo.signedUrl]))
    }
    sessions.value = cloudSessions.map((session) => ({ ...session, photo_url: signedPhotoUrls[session.photo_url] || session.photo_url }))
  }
  if (postResult.error) notify('Não foi possível carregar os covers. Confira a configuração do banco.')
  else posts.value = (postResult.data || []).map((post) => ({
    ...post,
    display_name: post.profile?.display_name || (post.user_id === user.value.id ? currentName.value : 'Cantor da comunidade'),
    cover_comments: (post.cover_comments || []).map((comment) => ({ ...comment, display_name: comment.profile?.display_name || (comment.user_id === user.value.id ? currentName.value : 'Cantor') })),
  }))
  isLoading.value = false
}

async function enterDemo() {
  if (supabase) {
    authError.value = 'O modo demonstração fica disponível quando o Supabase ainda não está configurado.'
    return
  }
  user.value = { id: 'demo-user', email: 'marina@praiseapp.com', user_metadata: { display_name: 'Marina Alves' } }
  isAdmin.value = false
  sessionStorage.setItem('praiseapp-demo-session', 'true')
  loadDemoData()
  await router.replace({ name: 'dashboard' })
  authError.value = ''
}

async function submitAuth() {
  authError.value = ''
  authNotice.value = ''
  if (!authEmail.value.trim() || !authPassword.value) {
    authError.value = 'Preencha seu e-mail e sua senha para continuar.'
    return
  }
  if (authMode.value === 'register' && !authName.value.trim()) {
    authError.value = 'Informe seu nome para criar a conta.'
    return
  }
  if (authPassword.value.length < 6) {
    authError.value = 'A senha precisa ter pelo menos 6 caracteres.'
    return
  }
  if (!supabase) {
    authError.value = 'Configure o Supabase para entrar com sua conta. Enquanto isso, use a demonstração.'
    return
  }
  authLoading.value = true
  const result = authMode.value === 'register'
    ? await supabase.auth.signUp({ email: authEmail.value.trim(), password: authPassword.value, options: { data: { display_name: authName.value.trim() } } })
    : await supabase.auth.signInWithPassword({ email: authEmail.value.trim(), password: authPassword.value })
  authLoading.value = false
  if (result.error) {
    authError.value = result.error.message === 'Invalid login credentials' ? 'E-mail ou senha incorretos.' : result.error.message
    return
  }
  if (authMode.value === 'register' && !result.data.session) {
    authNotice.value = 'Conta criada! Confira seu e-mail para confirmar o cadastro.'
    return
  }
  user.value = result.data.user
  await loadCloudData()
  await router.replace({ name: 'dashboard' })
}

async function logout() {
  if (supabase && user.value?.id !== 'demo-user') await supabase.auth.signOut()
  sessionStorage.removeItem('praiseapp-demo-session')
  user.value = null
  isAdmin.value = false
  sessions.value = []
  posts.value = []
  await router.replace({ name: 'login' })
}

function navigate(page) {
  if (page === 'admin' && !isAdmin.value) return
  if (page !== 'train') showTrainingForm.value = false
  router.push({ name: page })
}

async function updateCurrentUser(details) {
  if (!user.value) return
  user.value = {
    ...user.value,
    email: details.email,
    user_metadata: { ...user.value.user_metadata, display_name: details.display_name },
  }
  const { data } = await supabase.auth.refreshSession()
  if (data.session?.user) user.value = data.session.user
}

function openTraining(type = suggestedTraining.value.type) {
  trainingType.value = type
  showTrainingForm.value = true
  navigate('train')
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function handlePhoto(event) {
  const file = event.target.files?.[0]
  if (!file) return
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    notify('Escolha uma imagem JPG, PNG ou WebP.')
    return
  }
  if (file.size > 5 * 1024 * 1024) {
    notify('A imagem deve ter no máximo 5 MB.')
    return
  }
  if (trainingPhotoPreview.value) URL.revokeObjectURL(trainingPhotoPreview.value)
  trainingPhoto.value = file
  trainingPhotoPreview.value = URL.createObjectURL(file)
}

async function saveTraining() {
  if (!trainingDuration.value || trainingDuration.value < 1) {
    notify('Informe uma duração válida para o treino.')
    return
  }
  if (Number(trainingDuration.value) > 300) {
    notify('A duração máxima de uma sessão é 300 minutos.')
    return
  }
  trainingSaving.value = true
  const points = Math.max(5, Math.round(Number(trainingDuration.value) / 5) * 5)
  let photoUrl = null
  if (supabase && trainingPhoto.value) {
    const path = `${user.value.id}/${Date.now()}-${trainingPhoto.value.name.replace(/[^a-zA-Z0-9._-]/g, '-')}`
    const upload = await supabase.storage.from('training-photos').upload(path, trainingPhoto.value, { upsert: true })
    if (upload.error) {
      trainingSaving.value = false
      notify('Não foi possível enviar a foto. Confira o bucket training-photos.')
      return
    }
    photoUrl = path
  } else if (trainingPhoto.value) {
    try { photoUrl = await compressPhoto(trainingPhoto.value) }
    catch { trainingSaving.value = false; notify('Não foi possível preparar a foto. Tente outra imagem.'); return }
  }
  const item = { training_type: trainingType.value, duration_minutes: Number(trainingDuration.value), points, photo_url: photoUrl }
  if (supabase) {
    const result = await supabase.from('training_sessions').insert({ ...item, user_id: user.value.id }).select().single()
    if (result.error) {
      trainingSaving.value = false
      notify('Não foi possível salvar seu treino. Confira a tabela training_sessions.')
      return
    }
    const savedSession = result.data
    if (savedSession.photo_url) {
      const signed = await supabase.storage.from('training-photos').createSignedUrl(savedSession.photo_url, 60 * 60 * 24 * 7)
      savedSession.photo_url = signed.error ? '' : signed.data.signedUrl
    }
    sessions.value.unshift(savedSession)
  } else {
    sessions.value.unshift({ ...item, id: `demo-${Date.now()}`, created_at: new Date().toISOString() })
    persistDemoData()
  }
  trainingSaving.value = false
  showTrainingForm.value = false
  trainingPhoto.value = null
  const photoInput = document.getElementById('training-photo')
  if (photoInput) photoInput.value = ''
  if (trainingPhotoPreview.value) URL.revokeObjectURL(trainingPhotoPreview.value)
  trainingPhotoPreview.value = ''
  trainingDuration.value = 20
  notify('Treino registrado. Mais um passo na sua jornada!')
}

async function recordTrainingSession(trainingName, durationMinutes) {
  if (!user.value || !Number.isFinite(Number(durationMinutes))) return false
  const duration = Math.min(300, Math.max(1, Math.round(Number(durationMinutes))))
  const item = {
    training_type: String(trainingName || 'Rotina vocal').trim().slice(0, 80) || 'Rotina vocal',
    duration_minutes: duration,
    points: Math.max(5, Math.round(duration / 5) * 5),
    photo_url: null,
  }
  if (supabase) {
    const result = await supabase.from('training_sessions').insert({ ...item, user_id: user.value.id }).select().single()
    if (result.error) return false
    sessions.value.unshift(result.data)
  } else {
    sessions.value.unshift({ ...item, id: `demo-${Date.now()}`, created_at: new Date().toISOString() })
    persistDemoData()
  }
  return true
}

function youtubeSearch(voice) {
  const term = encodeURIComponent(`vocalize ${voice} aquecimento vocal`)
  return `https://www.youtube.com/results?search_query=${term}`
}

function videoEmbed(url) {
  try {
    const parsed = new URL(url)
    if (['youtu.be', 'www.youtu.be'].includes(parsed.hostname)) {
      const id = parsed.pathname.split('/').filter(Boolean)[0]
      if (/^[\w-]{11}$/.test(id || '')) return `https://www.youtube.com/embed/${id}`
    }
    if (['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com'].includes(parsed.hostname)) {
      const id = parsed.searchParams.get('v')
      if (id && /^[\w-]{11}$/.test(id)) return `https://www.youtube.com/embed/${id}`
      const embeddedId = parsed.pathname.match(/^\/embed\/([\w-]{11})$/)?.[1]
      if (embeddedId) return `https://www.youtube.com/embed/${embeddedId}`
    }
    if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(parsed.hostname)) {
      const id = parsed.pathname.split('/').filter(Boolean).pop()
      if (/^\d+$/.test(id || '')) return `https://player.vimeo.com/video/${id}`
    }
  } catch { /* URLs inválidas ficam como link externo. */ }
  return ''
}

async function addCover() {
  if (!coverTitle.value.trim() || !coverUrl.value.trim()) {
    notify('Adicione um título e o link do seu vídeo.')
    return
  }
  let parsed
  try { parsed = new URL(coverUrl.value.trim()) } catch { notify('Digite um link válido para o vídeo.'); return }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    notify('O link precisa começar com https://')
    return
  }
  coverSaving.value = true
  const newPost = { title: coverTitle.value.trim(), video_url: coverUrl.value.trim() }
  if (supabase) {
    const result = await supabase.from('cover_posts').insert({ ...newPost, user_id: user.value.id }).select().single()
    if (result.error) {
      coverSaving.value = false
      notify('Não foi possível publicar o cover. Confira a tabela cover_posts.')
      return
    }
    posts.value.unshift({ ...result.data, display_name: currentName.value, cover_comments: [], cover_likes: [] })
  } else {
    posts.value.unshift({ ...newPost, id: `cover-${Date.now()}`, user_id: user.value.id, display_name: currentName.value, created_at: new Date().toISOString(), cover_comments: [], cover_likes: [] })
    persistDemoData()
  }
  coverSaving.value = false
  coverTitle.value = ''
  coverUrl.value = ''
  coverComposer.value = false
  notify('Cover publicado na comunidade!')
}

function isLiked(post) {
  return (post.cover_likes || []).some((like) => like.user_id === user.value?.id)
}

async function toggleLike(post) {
  const existing = (post.cover_likes || []).find((like) => like.user_id === user.value?.id)
  if (supabase) {
    if (existing) {
      const result = await supabase.from('cover_likes').delete().eq('id', existing.id)
      if (result.error) { notify('Não foi possível atualizar sua curtida.'); return }
      post.cover_likes = post.cover_likes.filter((like) => like.id !== existing.id)
    } else {
      const result = await supabase.from('cover_likes').insert({ post_id: post.id, user_id: user.value.id }).select().single()
      if (result.error) { notify('Não foi possível atualizar sua curtida.'); return }
      post.cover_likes = [...(post.cover_likes || []), result.data]
    }
  } else if (existing) {
    post.cover_likes = post.cover_likes.filter((like) => like.id !== existing.id)
    persistDemoData()
  } else {
    post.cover_likes = [...(post.cover_likes || []), { id: `like-${Date.now()}`, user_id: user.value.id }]
    persistDemoData()
  }
}

async function addComment(post) {
  const body = commentDrafts.value[post.id]?.trim()
  if (!body) return
  if (supabase) {
    const result = await supabase.from('cover_comments').insert({ post_id: post.id, user_id: user.value.id, body }).select().single()
    if (result.error) { notify('Não foi possível publicar seu comentário.'); return }
    post.cover_comments = [...(post.cover_comments || []), { ...result.data, display_name: currentName.value }]
  } else {
    post.cover_comments = [...(post.cover_comments || []), { id: `comment-${Date.now()}`, body, user_id: user.value.id, display_name: currentName.value, created_at: new Date().toISOString() }]
    persistDemoData()
  }
  commentDrafts.value[post.id] = ''
}

function formatDate(value) {
  return new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }).format(new Date(value)).replace('.', '')
}

function formatRelative(value) {
  const elapsed = Math.max(0, Date.now() - new Date(value).getTime())
  const minutes = Math.floor(elapsed / 60000)
  if (minutes < 2) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'ontem'
  return `há ${days} dias`
}

onMounted(async () => {
  try {
    if (supabase) {
      const { data } = await supabase.auth.getSession()
      if (data.session?.user) {
        user.value = data.session.user
        await loadCloudData()
      }
      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.user) {
          const changedUser = user.value?.id !== session.user.id
          user.value = session.user
          if (changedUser) loadCloudData()
        } else {
          user.value = null
          isAdmin.value = false
          if (route.meta.requiresAuth) router.replace({ name: 'login' })
        }
      })
      authSubscription = listener.subscription
    } else if (sessionStorage.getItem('praiseapp-demo-session') === 'true') {
      user.value = { id: 'demo-user', email: 'marina@praiseapp.com', user_metadata: { display_name: 'Marina Alves' } }
      loadDemoData()
    }
  } finally {
    authReady.value = true
  }
})

onUnmounted(() => {
  authSubscription?.unsubscribe()
  clearTimeout(toastTimeout)
  if (trainingPhotoPreview.value) URL.revokeObjectURL(trainingPhotoPreview.value)
})

return {
  supabase, activePage, user, authReady, authMode, authName, authEmail, authPassword, authError, authNotice, authLoading,
  isLoading, toast, isAdmin, sessions, posts, selectedVoice, showTrainingForm, trainingType, trainingDuration,
  trainingPhoto, trainingPhotoPreview, trainingSaving, coverTitle, coverUrl, coverComposer, commentDrafts, openComments,
  coverSaving, navItems, pageTitles, currentName, initials, todayLabel, lastSevenDays, weekSessionCount, weekScore,
  monthScore, totalScore, weekMinutes, streak, suggestedTraining, maxChartMinutes, maxChartPoints, recentSessions,
  selectedVoiceInfo, trainingOptions, voiceTypes, submitAuth, sendPasswordReset, enterDemo, logout, navigate,
  openTraining, handlePhoto, saveTraining, recordTrainingSession, youtubeSearch, videoEmbed, addCover, isLiked, toggleLike,
  addComment, formatDate, formatRelative, notify, updateCurrentUser,
}
}
