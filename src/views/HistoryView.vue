<script setup>
import { computed, inject } from 'vue'

const { sessions, isLoading } = inject('praiseapp')

const orderedSessions = computed(() => [...sessions.value].sort((first, second) => (
  new Date(second.created_at).getTime() - new Date(first.created_at).getTime()
)))

const summary = computed(() => ({
  count: orderedSessions.value.length,
  minutes: orderedSessions.value.reduce((total, session) => total + Number(session.duration_minutes || 0), 0),
  points: orderedSessions.value.reduce((total, session) => total + Number(session.points || 0), 0),
}))

function formatSessionDate(value) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Data indisponível'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date)
}

function sessionIcon(type = '') {
  const normalizedType = type.toLocaleLowerCase('pt-BR')
  if (normalizedType.includes('respira')) return 'wind'
  if (normalizedType.includes('afina')) return 'target'
  if (normalizedType.includes('repert')) return 'music'
  return 'mic'
}
</script>

<template>
  <section class="history-page" aria-labelledby="history-title">
    <div class="history-intro panel">
      <div>
        <span class="panel-kicker">SUA JORNADA VOCAL</span>
        <h2 id="history-title">Cada sessão conta.</h2>
        <p>Veja seus treinos em ordem, acompanhe o tempo dedicado e celebre o progresso que já construiu.</p>
      </div>
      <span class="history-intro-icon" aria-hidden="true"><svg class="icon"><use href="#i-activity" /></svg></span>
    </div>

    <div class="history-summary" aria-label="Resumo dos treinos">
      <article class="panel history-summary-card">
        <span class="history-summary-icon"><svg class="icon"><use href="#i-activity" /></svg></span>
        <span class="panel-kicker">TREINOS REGISTRADOS</span>
        <strong>{{ summary.count }}</strong>
        <small>{{ summary.count === 1 ? 'sessão concluída' : 'sessões concluídas' }}</small>
      </article>
      <article class="panel history-summary-card">
        <span class="history-summary-icon history-time-icon"><svg class="icon"><use href="#i-clock" /></svg></span>
        <span class="panel-kicker">TEMPO DE PRÁTICA</span>
        <strong>{{ summary.minutes }} <small>min</small></strong>
        <small>{{ Math.floor(summary.minutes / 60) }} h e {{ summary.minutes % 60 }} min no total</small>
      </article>
      <article class="panel history-summary-card">
        <span class="history-summary-icon history-points-icon"><svg class="icon"><use href="#i-star" /></svg></span>
        <span class="panel-kicker">PONTOS CONQUISTADOS</span>
        <strong>{{ summary.points }} <small>pts</small></strong>
        <small>Somados em todas as sessões</small>
      </article>
    </div>

    <section class="panel history-list-panel" aria-label="Lista de treinos">
      <header class="history-list-heading">
        <div><span class="panel-kicker">TODAS AS SESSÕES</span><h3>Treinos registrados</h3></div>
        <span class="history-count">{{ summary.count }} {{ summary.count === 1 ? 'treino' : 'treinos' }}</span>
      </header>

      <div v-if="isLoading" class="history-loading" role="status">
        <span class="loading-spinner"></span><p>Carregando seu histórico...</p>
      </div>
      <div v-else-if="orderedSessions.length" class="history-session-list">
        <article v-for="session in orderedSessions" :key="session.id" class="history-session-row">
          <span class="history-session-icon"><svg class="icon"><use :href="`#i-${sessionIcon(session.training_type)}`" /></svg></span>
          <div class="history-session-copy">
            <b>{{ session.training_type || 'Treino vocal' }}</b>
            <span>{{ formatSessionDate(session.created_at) }}</span>
          </div>
          <span class="history-session-duration"><svg class="icon"><use href="#i-clock" /></svg>{{ session.duration_minutes }} min</span>
          <span class="history-session-points">+{{ session.points }} pts</span>
          <span class="history-session-status">Concluído</span>
          <a v-if="session.photo_url" class="history-session-photo" :href="session.photo_url" target="_blank" rel="noopener noreferrer" aria-label="Abrir foto do treino">
            <img :src="session.photo_url" alt="Foto adicionada ao treino" />
          </a>
        </article>
      </div>
      <div v-else class="history-empty">
        <span class="history-empty-icon"><svg class="icon"><use href="#i-mic" /></svg></span>
        <span class="panel-kicker">UM PASSO DE CADA VEZ</span>
        <h3>Seu histórico começa com uma rotina</h3>
        <p>Quando você concluir uma rotina vocal, ela aparecerá aqui com a data, duração e pontos conquistados.</p>
        <RouterLink class="button button-primary" :to="{ name: 'routines' }"><svg class="icon"><use href="#i-calendar" /></svg> Ver minhas rotinas</RouterLink>
      </div>
    </section>
  </section>
</template>

<style scoped>
.history-page { display: flex; flex-direction: column; gap: 15px; color: var(--ink); }
.history-intro { display: flex; min-height: 128px; align-items: center; justify-content: space-between; gap: 20px; padding: 23px 26px; border: 1px solid #e2ebf7; background: linear-gradient(110deg, #fff, #f4f8fe); }
.history-intro h2 { margin: 8px 0 5px; color: #284665; font: 800 21px/1.25 'Manrope', sans-serif; letter-spacing: -.45px; }
.history-intro p { max-width: 510px; margin: 0; color: #8292a6; font-size: 10px; line-height: 1.6; }
.history-intro-icon { display: grid; flex: 0 0 auto; place-items: center; width: 61px; height: 61px; color: #4c83c5; border: 1px solid #deebfa; border-radius: 19px; background: #fff; box-shadow: 0 8px 22px rgba(47, 92, 146, .08); transform: rotate(-5deg); }
.history-intro-icon .icon { width: 27px; height: 27px; }
.history-summary { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.history-summary-card { position: relative; display: flex; min-height: 112px; flex-direction: column; align-items: flex-start; padding: 15px; border: 1px solid #e9edf3; }
.history-summary-icon { position: absolute; top: 13px; right: 13px; display: grid; place-items: center; width: 29px; height: 29px; color: #4a80c3; border-radius: 9px; background: #edf4fd; }
.history-summary-icon .icon { width: 15px; height: 15px; }.history-time-icon { color: #7b70b7; background: #f2effb; }.history-points-icon { color: #cb9254; background: #fff4e9; }
.history-summary-card .panel-kicker { max-width: 75%; font-size: 8px; }.history-summary-card > strong { margin-top: 13px; color: #233953; font: 800 23px/1 'Manrope', sans-serif; letter-spacing: -.6px; }.history-summary-card > strong small { color: #8593a4; font-size: 10px; letter-spacing: 0; }.history-summary-card > small { margin-top: 5px; color: #8794a4; font-size: 8px; }
.history-list-panel { overflow: hidden; padding: 0 18px; border: 1px solid #e9edf3; }
.history-list-heading { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 16px 0 12px; }
.history-list-heading h3 { margin: 4px 0 0; color: #31465f; font: 800 13px/1.3 'Manrope', sans-serif; }
.history-count { padding: 6px 8px; color: #8492a3; border-radius: 6px; background: #f5f7fa; font-size: 8px; }
.history-session-list { border-top: 1px solid #edf0f4; }
.history-session-row { display: grid; grid-template-columns: 36px minmax(0, 1fr) auto auto auto auto; align-items: center; gap: 12px; min-height: 70px; border-bottom: 1px solid #f0f2f5; }
.history-session-row:last-child { border-bottom: 0; }
.history-session-icon { display: grid; place-items: center; width: 32px; height: 32px; color: #4f83c0; border-radius: 10px; background: #edf4fd; }
.history-session-icon .icon { width: 16px; height: 16px; }
.history-session-copy { display: flex; min-width: 0; flex-direction: column; gap: 5px; }
.history-session-copy b { overflow: hidden; color: #344b66; font-size: 10px; text-overflow: ellipsis; white-space: nowrap; }
.history-session-copy span { color: #8997a7; font-size: 8px; }
.history-session-duration { display: inline-flex; align-items: center; gap: 5px; color: #72849a; font-size: 8px; white-space: nowrap; }
.history-session-duration .icon { width: 13px; height: 13px; color: #8ba1bc; }
.history-session-points { padding: 6px 8px; color: #43846c; border-radius: 7px; background: #edf8f3; font-size: 8px; font-weight: 700; white-space: nowrap; }
.history-session-status { padding: 6px 8px; color: #48836f; border-radius: 20px; background: #edf8f3; font-size: 8px; font-weight: 700; white-space: nowrap; }
.history-session-photo { display: block; width: 42px; height: 42px; overflow: hidden; border: 1px solid #e7edf4; border-radius: 8px; }
.history-session-photo img { display: block; width: 100%; height: 100%; object-fit: cover; }
.history-loading { display: flex; min-height: 230px; flex-direction: column; align-items: center; justify-content: center; gap: 10px; color: #8795a5; font-size: 9px; }
.history-loading p { margin: 0; }
.history-empty { display: flex; min-height: 280px; flex-direction: column; align-items: center; justify-content: center; padding: 28px 16px; text-align: center; }
.history-empty-icon { display: grid; place-items: center; width: 46px; height: 46px; margin-bottom: 9px; color: #5287c8; border: 1px solid #e1ecfa; border-radius: 14px; background: #f1f6fd; }
.history-empty-icon .icon { width: 21px; height: 21px; }
.history-empty h3 { margin: 8px 0 5px; color: #304660; font: 800 14px/1.35 'Manrope', sans-serif; }
.history-empty p { max-width: 365px; margin: 0 0 14px; color: #8492a2; font-size: 9px; line-height: 1.6; }
.history-empty .button { min-height: 36px; font-size: 9px; }
@media (max-width: 900px) { .history-session-row { grid-template-columns: 34px minmax(0, 1fr) auto auto auto auto; gap: 8px; } }
@media (max-width: 700px) { .history-intro { min-height: 110px; padding: 18px; }.history-intro h2 { font-size: 18px; }.history-intro p { max-width: 340px; font-size: 9px; }.history-intro-icon { width: 48px; height: 48px; border-radius: 15px; }.history-intro-icon .icon { width: 22px; height: 22px; }.history-summary { gap: 7px; }.history-summary-card { min-height: 103px; padding: 11px 9px; }.history-summary-card .panel-kicker { max-width: 78%; font-size: 6px; }.history-summary-card > strong { margin-top: 13px; font-size: 19px; }.history-summary-card > strong small { font-size: 8px; }.history-summary-card > small { font-size: 7px; }.history-summary-icon { top: 9px; right: 8px; width: 24px; height: 24px; }.history-summary-icon .icon { width: 13px; height: 13px; }.history-list-panel { padding: 0 12px; }.history-session-row { grid-template-columns: 30px minmax(0, 1fr) auto; gap: 8px; min-height: 65px; padding: 7px 0; }.history-session-icon { width: 27px; height: 27px; }.history-session-copy b { font-size: 9px; }.history-session-copy span { font-size: 7px; line-height: 1.4; }.history-session-duration { grid-column: 2; grid-row: 2; justify-self: start; margin-top: -17px; font-size: 7px; }.history-session-points { grid-column: 3; grid-row: 1; padding: 5px 6px; font-size: 7px; }.history-session-status { grid-column: 3; grid-row: 2; justify-self: end; padding: 4px 6px; font-size: 6px; }.history-session-photo { display: none; } }
@media (max-width: 420px) { .history-summary { grid-template-columns: 1fr; }.history-summary-card { min-height: 88px; }.history-session-copy span { max-width: 190px; }.history-session-status { display: none; } }
</style>
