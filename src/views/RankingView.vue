<script setup>
import { computed, inject, onMounted, ref } from 'vue'

const { supabase, user, currentName, totalScore } = inject('praiseapp')
const leaderboard = ref([])
const isLoading = ref(true)
const loadError = ref('')
const isDemo = computed(() => !supabase || user.value?.id === 'demo-user')
const currentRank = computed(() => leaderboard.value.findIndex((entry) => entry.user_id === user.value?.id) + 1)
const currentEntry = computed(() => leaderboard.value.find((entry) => entry.user_id === user.value?.id))
const pointsToNextRank = computed(() => {
  if (currentRank.value <= 1) return 0
  const personAhead = leaderboard.value[currentRank.value - 2]
  return Math.max(0, Number(personAhead?.total_points || 0) - Number(currentEntry.value?.total_points || 0) + 1)
})

async function loadLeaderboard() {
  isLoading.value = true
  loadError.value = ''
  if (isDemo.value) {
    leaderboard.value = user.value ? [{
      rank_position: 1,
      user_id: user.value.id,
      display_name: currentName.value,
      total_points: Number(totalScore.value || 0),
    }] : []
    isLoading.value = false
    return
  }

  const { data, error } = await supabase.rpc('public_leaderboard')
  if (error) {
    console.error('Falha ao carregar ranking:', error)
    loadError.value = 'Não foi possível carregar o ranking. Verifique se o schema atualizado foi aplicado no Supabase.'
  } else {
    leaderboard.value = data || []
  }
  isLoading.value = false
}

function pointsLabel(points) {
  return new Intl.NumberFormat('pt-BR').format(Number(points || 0))
}

onMounted(loadLeaderboard)
</script>

<template>
  <section class="leaderboard-page">
    <div class="leaderboard-intro panel">
      <div><span class="panel-kicker">COMUNIDADE PRAISEAPP</span><h2>Cada treino conta.</h2><p>Veja como a prática da comunidade se transforma em pontuação.</p></div>
      <span class="leaderboard-hero-icon"><svg class="icon"><use href="#i-trophy" /></svg></span>
    </div>

    <div class="leaderboard-layout">
      <section class="panel leaderboard-panel">
        <header class="leaderboard-heading"><div><span class="panel-kicker">PLACAR GERAL</span><h3>Ranking de pontuação</h3></div><span class="participant-count"><svg class="icon"><use href="#i-users" /></svg>{{ leaderboard.length }} {{ leaderboard.length === 1 ? 'pessoa' : 'pessoas' }}</span></header>

        <div v-if="isLoading" class="leaderboard-state"><span class="loading-spinner"></span><p>Carregando ranking...</p></div>
        <div v-else-if="loadError" class="leaderboard-state"><span class="leaderboard-state-icon"><svg class="icon"><use href="#i-refresh" /></svg></span><h4>Ranking indisponível</h4><p>{{ loadError }}</p><button class="button button-primary" type="button" @click="loadLeaderboard">Tentar novamente</button></div>
        <div v-else-if="leaderboard.length" class="leaderboard-table-wrap">
          <table class="leaderboard-table">
            <thead><tr><th scope="col">Posição</th><th scope="col">Pessoa</th><th scope="col" class="points-column">Pontuação</th></tr></thead>
            <tbody>
              <tr v-for="entry in leaderboard" :key="entry.user_id" :class="{ 'current-user-row': entry.user_id === user?.id }" :aria-current="entry.user_id === user?.id ? 'true' : undefined">
                <td><span class="rank-number" :class="{ 'rank-first': entry.rank_position === 1, 'rank-second': entry.rank_position === 2, 'rank-third': entry.rank_position === 3 }"><svg v-if="entry.rank_position <= 3" class="icon"><use href="#i-trophy" /></svg><template v-else>{{ entry.rank_position }}</template></span></td>
                <td><div class="leaderboard-person"><span class="leaderboard-avatar">{{ (entry.display_name || 'P').trim().charAt(0).toUpperCase() }}</span><span class="leaderboard-person-name">{{ entry.display_name || 'Cantor(a)' }}<small v-if="entry.user_id === user?.id">Você</small></span></div></td>
                <td class="points-column"><strong>{{ pointsLabel(entry.total_points) }}</strong><small>pts</small></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="leaderboard-state"><span class="leaderboard-state-icon"><svg class="icon"><use href="#i-trophy" /></svg></span><h4>O placar começa com a comunidade</h4><p>Quando houver pessoas e treinos registrados, a classificação aparecerá aqui.</p></div>
        <p v-if="!isLoading && !loadError && isDemo" class="demo-ranking-note">No modo demonstração, somente sua pontuação está disponível. O ranking de todos os usuários aparece conectado ao Supabase.</p>
      </section>

      <aside class="panel my-rank-card">
        <span class="my-rank-orbit"></span>
        <span class="panel-kicker">SUA POSIÇÃO</span>
        <div v-if="isLoading" class="my-rank-loading"><span class="loading-spinner"></span></div>
        <template v-else-if="!loadError && currentRank">
          <strong class="my-rank-number">#{{ currentRank }}</strong>
          <span class="my-rank-caption">de {{ leaderboard.length }} {{ leaderboard.length === 1 ? 'pessoa' : 'pessoas' }}</span>
          <div class="my-rank-divider"></div>
          <span class="my-points-label">SUA PONTUAÇÃO</span>
          <strong class="my-points-number">{{ pointsLabel(currentEntry?.total_points) }} <small>pts</small></strong>
          <p v-if="currentRank === 1" class="rank-encouragement">Você está no topo do ranking. Continue praticando!</p>
          <p v-else class="rank-encouragement">Faltam <b>{{ pointsToNextRank }}</b> {{ pointsToNextRank === 1 ? 'ponto' : 'pontos' }} para avançar uma posição.</p>
        </template>
        <p v-else-if="loadError" class="my-rank-unavailable">Sua posição aparecerá quando o ranking puder ser carregado.</p>
        <p v-else class="my-rank-unavailable">Sua posição será exibida assim que sua conta aparecer no placar.</p>
        <div class="my-rank-foot"><svg class="icon"><use href="#i-sparkles" /></svg> Seu ritmo é único. Continue no seu tempo.</div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.leaderboard-page { display: flex; flex-direction: column; gap: 16px; }
.leaderboard-intro { position: relative; display: flex; align-items: center; justify-content: space-between; min-height: 116px; padding: 22px 26px; overflow: hidden; border: 1px solid #e3ebf6; background: linear-gradient(110deg, #f2f7fe, #fbfcff); }.leaderboard-intro::after { position: absolute; top: -105px; right: 4%; width: 220px; height: 220px; border: 1px solid #e5edf8; border-radius: 50%; box-shadow: 0 0 0 20px rgba(223, 234, 249, .27), 0 0 0 42px rgba(223, 234, 249, .18); content: ''; }.leaderboard-intro .panel-kicker { color: #899db7; }.leaderboard-intro h2 { margin: 7px 0 5px; color: #345276; font: 800 20px/1.25 'Manrope', sans-serif; letter-spacing: -.6px; }.leaderboard-intro p { margin: 0; color: #8696aa; font-size: 10px; }.leaderboard-hero-icon { position: relative; z-index: 1; display: grid; place-items: center; width: 65px; height: 65px; margin-right: 4%; color: #5684c0; border: 1px solid #dde8f6; border-radius: 17px; background: rgba(255,255,255,.8); transform: rotate(6deg); }.leaderboard-hero-icon .icon { width: 30px; height: 30px; }
.leaderboard-layout { display: grid; grid-template-columns: minmax(0, 1fr) 270px; align-items: start; gap: 16px; }.leaderboard-panel { min-width: 0; padding: 18px 20px 13px; border: 1px solid #e8edf4; }.leaderboard-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding-bottom: 13px; }.leaderboard-heading h3 { margin: 4px 0 0; color: #314b69; font: 800 15px/1.3 'Manrope', sans-serif; }.participant-count { display: inline-flex; align-items: center; gap: 5px; padding: 6px 9px; color: #75869c; border-radius: 7px; background: #f4f7fb; font-size: 8px; }.participant-count .icon { width: 13px; height: 13px; color: #7394bc; }.leaderboard-table-wrap { max-height: 660px; overflow: auto; border: 1px solid #edf0f4; border-radius: 10px; }.leaderboard-table { width: 100%; border-collapse: collapse; text-align: left; }.leaderboard-table thead { position: sticky; z-index: 1; top: 0; background: #f8fafd; }.leaderboard-table th { height: 39px; padding: 0 14px; color: #8695a7; border-bottom: 1px solid #edf0f4; font: 700 8px 'Manrope', sans-serif; letter-spacing: .35px; }.leaderboard-table td { height: 57px; padding: 7px 14px; border-bottom: 1px solid #f0f2f5; }.leaderboard-table tbody tr:last-child td { border-bottom: 0; }.leaderboard-table tbody tr { transition: background .15s; }.leaderboard-table tbody tr:hover { background: #fafcff; }.leaderboard-table tbody tr.current-user-row { background: #f0f6ff; }.leaderboard-table tbody tr.current-user-row td:first-child { box-shadow: inset 3px 0 #4d86d2; }.rank-number { display: grid; place-items: center; width: 27px; height: 27px; color: #75869a; border-radius: 8px; background: #f3f5f8; font: 800 9px 'Manrope', sans-serif; }.rank-number .icon { width: 14px; height: 14px; }.rank-first { color: #b77a20; background: #fff3d9; }.rank-second { color: #6f8298; background: #edf1f5; }.rank-third { color: #ae7152; background: #f8eee8; }.leaderboard-person { display: flex; align-items: center; gap: 9px; min-width: 0; }.leaderboard-avatar { display: grid; flex: 0 0 auto; place-items: center; width: 31px; height: 31px; color: #4b7eb8; border-radius: 50%; background: #eaf2fc; font: 700 10px 'Manrope', sans-serif; }.leaderboard-person-name { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; color: #3d526b; font-size: 9px; font-weight: 700; }.leaderboard-person-name small { padding: 4px 6px; color: #4175b4; border-radius: 20px; background: #e2efff; font-size: 7px; font-weight: 700; }.points-column { text-align: right !important; white-space: nowrap; }.leaderboard-table td.points-column strong { color: #355575; font: 800 11px 'Manrope', sans-serif; }.leaderboard-table td.points-column small { margin-left: 4px; color: #8a99aa; font-size: 8px; }
.leaderboard-state { display: flex; min-height: 250px; flex-direction: column; align-items: center; justify-content: center; padding: 25px; text-align: center; }.leaderboard-state-icon { display: grid; place-items: center; width: 43px; height: 43px; color: #5684c0; border-radius: 13px; background: #edf4fd; }.leaderboard-state-icon .icon { width: 20px; height: 20px; }.leaderboard-state h4 { margin: 12px 0 5px; color: #3b526e; font: 800 13px 'Manrope', sans-serif; }.leaderboard-state p { max-width: 350px; margin: 0 0 13px; color: #8694a4; font-size: 9px; line-height: 1.6; }.leaderboard-state .button { min-height: 34px; font-size: 8px; }.demo-ranking-note { margin: 11px 2px 0; color: #8e9aab; font-size: 8px; line-height: 1.5; }
.my-rank-card { position: sticky; top: 84px; display: flex; min-height: 300px; flex-direction: column; align-items: flex-start; padding: 20px 19px 13px; overflow: hidden; border: 1px solid #dfe9f7; background: linear-gradient(145deg, #f5f9ff, #fff 72%); }.my-rank-orbit { position: absolute; top: -75px; right: -65px; width: 185px; height: 185px; border: 1px solid #e5edf8; border-radius: 50%; box-shadow: 0 0 0 15px rgba(229,237,248,.4); }.my-rank-card > .panel-kicker { position: relative; z-index: 1; color: #8398b2; }.my-rank-number { position: relative; z-index: 1; margin-top: 19px; color: #356fae; font: 800 49px/.95 'Manrope', sans-serif; letter-spacing: -2px; }.my-rank-caption { margin-top: 6px; color: #8796a8; font-size: 9px; }.my-rank-divider { width: 100%; height: 1px; margin: 18px 0 13px; background: #e9eef5; }.my-points-label { color: #9aa6b5; font: 700 7px 'Manrope', sans-serif; letter-spacing: .8px; }.my-points-number { margin-top: 5px; color: #304e6d; font: 800 20px 'Manrope', sans-serif; }.my-points-number small { color: #8494a8; font: 600 9px 'DM Sans', sans-serif; }.rank-encouragement { min-height: 34px; margin: 9px 0 12px; color: #8391a2; font-size: 8px; line-height: 1.55; }.rank-encouragement b { color: #3d78b9; }.my-rank-foot { display: flex; align-items: flex-start; gap: 6px; width: 100%; padding-top: 10px; margin-top: auto; color: #8b99a9; border-top: 1px solid #e9eef5; font-size: 7px; line-height: 1.45; }.my-rank-foot .icon { width: 13px; height: 13px; flex: 0 0 auto; color: #7b9ec7; }.my-rank-loading { display: grid; min-height: 150px; width: 100%; place-items: center; }.my-rank-unavailable { margin: 20px 0; color: #8593a3; font-size: 9px; line-height: 1.6; }
@media (max-width: 820px) { .leaderboard-layout { grid-template-columns: 1fr; }.my-rank-card { position: relative; top: auto; min-height: 235px; }.my-rank-number { margin-top: 12px; }.my-rank-divider { margin: 12px 0 9px; } }
@media (max-width: 520px) { .leaderboard-page { gap: 11px; }.leaderboard-intro { min-height: 98px; padding: 16px; }.leaderboard-intro h2 { font-size: 16px; }.leaderboard-intro p { max-width: 240px; font-size: 8px; }.leaderboard-hero-icon { width: 48px; height: 48px; margin-right: 8px; border-radius: 13px; }.leaderboard-hero-icon .icon { width: 23px; height: 23px; }.leaderboard-panel { padding: 13px 10px 10px; }.leaderboard-heading h3 { font-size: 12px; }.leaderboard-table th { height: 35px; padding: 0 8px; font-size: 7px; }.leaderboard-table td { height: 51px; padding: 6px 8px; }.rank-number { width: 24px; height: 24px; }.leaderboard-avatar { width: 27px; height: 27px; }.leaderboard-person { gap: 6px; }.leaderboard-person-name { font-size: 8px; }.leaderboard-table td.points-column strong { font-size: 9px; }.leaderboard-table td.points-column small { font-size: 7px; }.my-rank-card { padding: 16px 15px 12px; } }
</style>
