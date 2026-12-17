<script setup>
import { computed, onMounted, ref } from 'vue'

const props = defineProps({
  supabase: { type: Object, required: true },
  currentUserId: { type: String, required: true },
})
const emit = defineEmits(['self-updated'])

const users = ref([])
const search = ref('')
const loading = ref(true)
const saving = ref(false)
const deleting = ref(false)
const errorMessage = ref('')
const editTarget = ref(null)
const deleteTarget = ref(null)
const nameInput = ref('')
const emailInput = ref('')

const filteredUsers = computed(() => {
  const term = search.value.trim().toLocaleLowerCase('pt-BR')
  if (!term) return users.value
  return users.value.filter((user) => `${user.display_name} ${user.email}`.toLocaleLowerCase('pt-BR').includes(term))
})
const trainingTotal = computed(() => users.value.reduce((sum, user) => sum + Number(user.training_count || 0), 0))
const adminTotal = computed(() => users.value.filter((user) => user.role === 'admin').length)

async function invokeAdmin(options) {
  const { data, error } = await props.supabase.functions.invoke('admin-users', options)
  if (!error) return { data, error: null }
  let message = error.message || 'Não foi possível concluir a solicitação.'
  console.error('Falha ao chamar a Edge Function admin-users:', error.name, error.context)
  if (error.name === 'FunctionsFetchError') {
    message = 'Não foi possível conectar à função admin-users. Confirme a URL do projeto, a conexão e se a função já foi publicada no Supabase.'
  }
  if (error.context instanceof Response) {
    try {
      const body = await error.context.json()
      if (body.error) message = body.error
    } catch { /* Usa a mensagem padrão do cliente Supabase. */ }
  }
  return { data: null, error: message }
}

async function loadUsers() {
  loading.value = true
  errorMessage.value = ''
  const result = await invokeAdmin({ method: 'GET' })
  if (result.error) errorMessage.value = result.error
  else users.value = result.data?.users || []
  loading.value = false
}

function formatDateTime(value) {
  if (!value) return 'Nunca acessou'
  return new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(new Date(value)).replace('.', '')
}

function openEdit(user) {
  editTarget.value = user
  nameInput.value = user.display_name || ''
  emailInput.value = user.email || ''
}

async function saveUser() {
  if (!editTarget.value) return
  saving.value = true
  errorMessage.value = ''
  const result = await invokeAdmin({
    method: 'PATCH',
    body: { id: editTarget.value.id, display_name: nameInput.value.trim(), email: emailInput.value.trim() },
  })
  saving.value = false
  if (result.error) {
    errorMessage.value = result.error
    return
  }
  const updated = {
    ...editTarget.value,
    ...result.data.user,
    display_name: result.data.display_name || nameInput.value.trim(),
    training_count: editTarget.value.training_count,
  }
  users.value = users.value.map((user) => user.id === updated.id ? updated : user)
  if (updated.id === props.currentUserId) emit('self-updated', { email: updated.email, display_name: updated.display_name })
  editTarget.value = null
}

async function deleteUser() {
  if (!deleteTarget.value) return
  deleting.value = true
  errorMessage.value = ''
  const target = deleteTarget.value
  const result = await invokeAdmin({ method: 'DELETE', body: { id: target.id } })
  deleting.value = false
  if (result.error) {
    errorMessage.value = result.error
    deleteTarget.value = null
    return
  }
  users.value = users.value.filter((user) => user.id !== target.id)
  deleteTarget.value = null
}

onMounted(loadUsers)
</script>

<template>
  <section class="admin-summary">
    <div class="admin-summary-copy">
      <span class="panel-kicker">CONTROLE DE ACESSO</span>
      <h2>Gestão de usuários</h2>
      <p>Consulte as contas, acompanhe a atividade e mantenha a comunidade organizada.</p>
    </div>
    <div class="admin-summary-mark"><svg class="icon"><use href="#i-shield" /></svg><span>ÁREA RESTRITA</span></div>
  </section>

  <section class="admin-metrics" aria-label="Resumo de usuários">
    <article class="panel admin-metric"><span class="admin-metric-icon"><svg class="icon"><use href="#i-users" /></svg></span><span class="panel-kicker">CONTAS CADASTRADAS</span><strong>{{ users.length }}</strong><small>usuários no PraiseApp</small></article>
    <article class="panel admin-metric"><span class="admin-metric-icon metric-training"><svg class="icon"><use href="#i-activity" /></svg></span><span class="panel-kicker">TREINOS REGISTRADOS</span><strong>{{ trainingTotal }}</strong><small>sessões da comunidade</small></article>
    <article class="panel admin-metric"><span class="admin-metric-icon metric-admin"><svg class="icon"><use href="#i-shield" /></svg></span><span class="panel-kicker">ADMINISTRADORES</span><strong>{{ adminTotal }}</strong><small>contas com acesso admin</small></article>
  </section>

  <section class="panel admin-table-panel">
    <div class="admin-table-heading">
      <div><span class="panel-kicker">MEMBROS</span><h3>Usuários cadastrados</h3></div>
      <div class="admin-table-tools">
        <label class="admin-search"><svg class="icon"><use href="#i-search" /></svg><input v-model="search" type="search" placeholder="Buscar nome ou e-mail" aria-label="Buscar usuário por nome ou e-mail" /></label>
        <button class="admin-refresh" type="button" :disabled="loading" @click="loadUsers"><svg class="icon"><use href="#i-refresh" /></svg><span>Atualizar</span></button>
      </div>
    </div>
    <div v-if="errorMessage" class="admin-error" role="alert"><span>{{ errorMessage }}</span><button type="button" @click="loadUsers">Tentar novamente</button></div>
    <div v-if="loading" class="admin-loading"><span class="admin-spinner"></span><p>Carregando usuários...</p></div>
    <div v-else-if="filteredUsers.length" class="admin-table-scroll">
      <table class="admin-table">
        <thead><tr><th>USUÁRIO</th><th>CADASTRO</th><th>ÚLTIMO LOGIN</th><th>TREINOS</th><th>CLASSE</th><th><span class="sr-only">Ações</span></th></tr></thead>
        <tbody>
          <tr v-for="member in filteredUsers" :key="member.id">
            <td><div class="admin-user-cell"><span class="admin-avatar">{{ (member.display_name || 'C').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase() }}</span><span><b>{{ member.display_name || 'Cantor(a)' }}</b><small>{{ member.email }}</small></span></div></td>
            <td><span class="admin-date">{{ formatDateTime(member.created_at) }}</span></td>
            <td><span class="admin-date" :class="{ 'never-login': !member.last_sign_in_at }">{{ formatDateTime(member.last_sign_in_at) }}</span></td>
            <td><span class="training-count">{{ member.training_count || 0 }} <small>{{ Number(member.training_count || 0) === 1 ? 'treino' : 'treinos' }}</small></span></td>
            <td><span class="role-pill" :class="member.role === 'admin' ? 'role-admin' : 'role-member'"><i></i>{{ member.role === 'admin' ? 'Admin' : 'Membro' }}</span></td>
            <td><div class="admin-row-actions"><button class="row-action edit-action" type="button" :aria-label="`Editar ${member.display_name}`" title="Editar informações" @click="openEdit(member)"><svg class="icon"><use href="#i-pencil" /></svg></button><button class="row-action delete-action" type="button" :disabled="member.id === currentUserId" :aria-label="`Excluir ${member.display_name}`" :title="member.id === currentUserId ? 'Você não pode excluir a própria conta por aqui' : 'Excluir usuário'" @click="deleteTarget = member"><svg class="icon"><use href="#i-trash" /></svg></button></div></td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else class="admin-empty"><span><svg class="icon"><use href="#i-users" /></svg></span><b>{{ search ? 'Nenhum usuário encontrado' : 'Ainda não há usuários cadastrados' }}</b><small>{{ search ? 'Tente buscar por outro nome ou e-mail.' : 'Novas contas aparecerão aqui.' }}</small></div>
    <footer v-if="!loading" class="admin-table-footer"><span>Exibindo {{ filteredUsers.length }} de {{ users.length }} usuários</span><span>Dados atualizados ao abrir esta página</span></footer>
  </section>

  <div v-if="editTarget" class="admin-modal-backdrop" @click.self="editTarget = null">
    <section class="admin-modal" role="dialog" aria-modal="true" aria-labelledby="edit-user-title">
      <button class="admin-modal-close" type="button" aria-label="Fechar" @click="editTarget = null"><svg class="icon"><use href="#i-close" /></svg></button>
      <span class="admin-modal-icon"><svg class="icon"><use href="#i-pencil" /></svg></span>
      <span class="panel-kicker">EDITAR CONTA</span><h3 id="edit-user-title">Informações do usuário</h3><p class="admin-modal-description">Atualize o nome e o e-mail desta conta.</p>
      <form class="admin-edit-form" @submit.prevent="saveUser">
        <label><span>Nome de exibição</span><input v-model="nameInput" type="text" minlength="2" maxlength="80" required /></label>
        <label><span>E-mail</span><input v-model="emailInput" type="email" maxlength="254" required /></label>
        <p v-if="errorMessage" class="admin-modal-error" role="alert">{{ errorMessage }}</p>
        <div class="admin-modal-actions"><button class="admin-cancel-button" type="button" @click="editTarget = null">Cancelar</button><button class="button button-primary" type="submit" :disabled="saving">{{ saving ? 'Salvando...' : 'Salvar alterações' }}</button></div>
      </form>
    </section>
  </div>

  <div v-if="deleteTarget" class="admin-modal-backdrop" @click.self="deleteTarget = null">
    <section class="admin-modal delete-modal" role="alertdialog" aria-modal="true" aria-labelledby="delete-user-title">
      <button class="admin-modal-close" type="button" aria-label="Fechar" @click="deleteTarget = null"><svg class="icon"><use href="#i-close" /></svg></button>
      <span class="admin-modal-icon delete-modal-icon"><svg class="icon"><use href="#i-trash" /></svg></span>
      <span class="panel-kicker">EXCLUSÃO PERMANENTE</span><h3 id="delete-user-title">Excluir esta conta?</h3>
      <p class="admin-modal-description"><b>{{ deleteTarget.display_name }}</b> ({{ deleteTarget.email }}) perderá o acesso. Treinos, covers, curtidas e comentários associados também serão removidos.</p>
      <p v-if="errorMessage" class="admin-modal-error" role="alert">{{ errorMessage }}</p>
      <div class="admin-modal-actions"><button class="admin-cancel-button" type="button" @click="deleteTarget = null">Cancelar</button><button class="button danger-button" type="button" :disabled="deleting" @click="deleteUser">{{ deleting ? 'Excluindo...' : 'Excluir usuário' }}</button></div>
    </section>
  </div>
</template>

<style scoped>
.admin-summary { display:flex; justify-content:space-between; align-items:center; min-height:122px; margin-bottom:14px; padding:20px 24px; border:1px solid #e6edf7; border-radius:13px; background:linear-gradient(108deg,#f0f6ff,#fbfcff 75%); }
.admin-summary h2 { margin:7px 0 5px; color:#335579; font:800 19px 'Manrope',sans-serif; letter-spacing:-.6px; }
.admin-summary p { color:#8797aa; font-size:10px; }
.admin-summary-mark { display:flex; flex-direction:column; align-items:center; gap:7px; margin-right:22px; color:#5f86b7; font:700 7px 'Manrope',sans-serif; letter-spacing:1px; }
.admin-summary-mark .icon { width:31px; height:31px; stroke-width:1.4; }
.admin-metrics { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin-bottom:14px; }
.admin-metric { position:relative; min-height:112px; padding:14px 15px; }
.admin-metric-icon { position:absolute; top:12px; right:13px; display:grid; place-items:center; width:27px; height:27px; color:#4d82c5; border-radius:8px; background:#edf4fd; }
.admin-metric-icon .icon { width:15px; height:15px; }.metric-training { color:#568d8b; background:#edf7f5; }.metric-admin { color:#8b79c6; background:#f3f0fb; }
.admin-metric .panel-kicker { max-width:75%; font-size:8px; }.admin-metric strong { display:block; margin-top:13px; color:#334d69; font:800 21px 'Manrope',sans-serif; }.admin-metric small { color:#9ba7b5; font-size:8px; }
.admin-table-panel { overflow:hidden; padding:17px 18px 0; }
.admin-table-heading { display:flex; align-items:center; justify-content:space-between; gap:15px; margin-bottom:14px; }.admin-table-heading h3 { margin:5px 0 0; color:#334b66; font:700 13px 'Manrope',sans-serif; }
.admin-table-tools { display:flex; align-items:center; gap:8px; }.admin-search { display:flex; align-items:center; gap:7px; width:210px; height:34px; padding:0 9px; border:1px solid #e8edf3; border-radius:8px; background:#fff; }.admin-search .icon { width:14px; height:14px; color:#9ba8b8; }.admin-search input { width:100%; min-width:0; border:0; outline:0; color:#4c6078; font-size:9px; }.admin-search input::placeholder { color:#a6b0bd; }.admin-refresh { display:flex; align-items:center; gap:5px; height:34px; padding:0 9px; color:#6382a5; border:1px solid #e8edf3; border-radius:8px; background:#fff; cursor:pointer; font-size:8px; font-weight:700; }.admin-refresh:hover { background:#f7faff; }.admin-refresh .icon { width:13px; height:13px; }
.admin-table-scroll { width:100%; overflow-x:auto; }.admin-table { width:100%; min-width:790px; border-collapse:collapse; text-align:left; }.admin-table thead { background:#f8fafd; }.admin-table th { height:34px; padding:0 9px; color:#9aa7b5; font:700 7px 'Manrope',sans-serif; letter-spacing:.7px; white-space:nowrap; }.admin-table td { height:59px; padding:6px 9px; border-bottom:1px solid #f0f2f6; }.admin-table tbody tr:last-child td { border-bottom:0; }.admin-user-cell { display:flex; align-items:center; gap:8px; min-width:180px; }.admin-avatar { display:grid; place-items:center; flex:0 0 auto; width:29px; height:29px; color:#4d7eae; border:1px solid #e4ecf6; border-radius:50%; background:#f1f6fc; font:700 8px 'Manrope',sans-serif; }.admin-user-cell > span:last-child { display:flex; flex-direction:column; gap:4px; min-width:0; }.admin-user-cell b { max-width:170px; overflow:hidden; color:#4c6078; font-size:9px; text-overflow:ellipsis; white-space:nowrap; }.admin-user-cell small { max-width:180px; overflow:hidden; color:#9ba7b5; font-size:8px; text-overflow:ellipsis; white-space:nowrap; }.admin-date { color:#78899d; font-size:8px; white-space:nowrap; }.never-login { color:#aab3bd; font-style:italic; }.training-count { color:#526f91; font:700 9px 'Manrope',sans-serif; white-space:nowrap; }.training-count small { color:#9ba7b5; font:500 8px 'DM Sans',sans-serif; }.role-pill { display:inline-flex; align-items:center; gap:5px; padding:5px 7px; border-radius:6px; font-size:8px; white-space:nowrap; }.role-pill i { width:5px; height:5px; border-radius:50%; background:currentColor; }.role-admin { color:#7968b7; background:#f3f0fb; }.role-member { color:#6d8bad; background:#eef4fb; }.admin-row-actions { display:flex; justify-content:flex-end; gap:4px; }.row-action { display:grid; place-items:center; width:28px; height:28px; color:#7d94ae; border:1px solid transparent; border-radius:7px; background:transparent; cursor:pointer; }.row-action:hover { border-color:#e7edf5; background:#f6f9fd; }.row-action .icon { width:14px; height:14px; }.delete-action { color:#c78588; }.delete-action:hover { border-color:#f3e3e4; background:#fff7f7; }.delete-action:disabled { opacity:.35; cursor:not-allowed; }.admin-table-footer { display:flex; justify-content:space-between; gap:10px; padding:11px 1px 12px; color:#a0abb8; border-top:1px solid #eef1f5; font-size:8px; }.admin-error { display:flex; justify-content:space-between; gap:10px; margin:5px 0 12px; padding:9px 11px; color:#a34956; border:1px solid #f2dfe2; border-radius:8px; background:#fff8f8; font-size:9px; }.admin-error button { padding:0; color:#a34956; border:0; background:none; cursor:pointer; font-size:8px; font-weight:700; }.admin-loading { display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:190px; gap:10px; color:#8999aa; font-size:9px; }.admin-spinner { width:23px; height:23px; border:2px solid #e2eaf4; border-top-color:#5689cb; border-radius:50%; animation:admin-spin .8s linear infinite; }.admin-empty { display:flex; flex-direction:column; align-items:center; gap:7px; padding:35px 10px; color:#71869f; }.admin-empty > span { display:grid; place-items:center; width:38px; height:38px; margin-bottom:4px; color:#6288b8; border-radius:12px; background:#eff5fc; }.admin-empty .icon { width:18px; height:18px; }.admin-empty b { font:700 10px 'Manrope',sans-serif; }.admin-empty small { color:#9aa6b4; font-size:8px; }.sr-only { position:absolute; width:1px; height:1px; padding:0; margin:-1px; overflow:hidden; clip:rect(0,0,0,0); white-space:nowrap; border:0; }
.admin-modal-backdrop { position:fixed; inset:0; z-index:40; display:grid; place-items:center; padding:18px; background:rgba(19,37,60,.34); backdrop-filter:blur(3px); }.admin-modal { position:relative; width:min(100%,420px); padding:25px; border:1px solid #e6ebf2; border-radius:15px; background:#fff; box-shadow:0 20px 55px rgba(24,46,75,.2); }.admin-modal-close { position:absolute; top:12px; right:12px; display:grid; place-items:center; width:30px; height:30px; color:#8a99aa; border:0; border-radius:8px; background:#f6f8fb; cursor:pointer; }.admin-modal-close .icon { width:15px; height:15px; }.admin-modal-icon { display:grid; place-items:center; width:36px; height:36px; margin-bottom:14px; color:#5688c8; border-radius:11px; background:#edf4fd; }.admin-modal-icon .icon { width:17px; height:17px; }.admin-modal h3 { margin:6px 0; color:#324b67; font:700 16px 'Manrope',sans-serif; }.admin-modal-description { margin:0 0 17px; color:#8796a8; font-size:9px; line-height:1.6; }.admin-edit-form { display:flex; flex-direction:column; gap:12px; }.admin-edit-form label { display:flex; flex-direction:column; gap:6px; color:#596d84; font-size:9px; font-weight:700; }.admin-edit-form input { height:39px; padding:0 10px; color:#4b6078; border:1px solid #e5ebf2; border-radius:8px; outline:0; font-size:10px; }.admin-edit-form input:focus { border-color:#9bb9df; }.admin-modal-actions { display:flex; justify-content:flex-end; gap:8px; margin-top:8px; }.admin-modal-actions .button { min-height:36px; font-size:9px; }.admin-cancel-button { min-height:36px; padding:0 13px; color:#7e8da0; border:1px solid #e6ebf1; border-radius:8px; background:#fff; cursor:pointer; font-size:9px; font-weight:700; }.admin-cancel-button:hover { background:#f8fafc; }.admin-modal-error { margin:0; color:#b54a56; font-size:9px; }.delete-modal-icon { color:#c5797e; background:#fff0f1; }.danger-button { color:#fff; background:#c56870; box-shadow:0 5px 12px rgba(181,76,85,.16); }.danger-button:hover { background:#b75760; }
@keyframes admin-spin { to { transform:rotate(360deg); } }
@media (max-width:700px) { .admin-summary { min-height:105px; padding:15px 14px; }.admin-summary p { max-width:270px; font-size:8px; line-height:1.5; }.admin-summary-mark { margin-right:3px; font-size:6px; }.admin-summary-mark .icon { width:25px; height:25px; }.admin-metrics { gap:7px; }.admin-metric { min-height:100px; padding:10px 9px; }.admin-metric-icon { top:9px; right:8px; width:22px; height:22px; }.admin-metric-icon .icon { width:12px; height:12px; }.admin-metric .panel-kicker { max-width:68%; font-size:6px; line-height:1.4; }.admin-metric strong { margin-top:15px; font-size:18px; }.admin-metric small { font-size:7px; }.admin-table-panel { padding:13px 10px 0; }.admin-table-heading { align-items:flex-start; flex-direction:column; gap:10px; }.admin-table-tools { width:100%; }.admin-search { flex:1; width:auto; }.admin-table-footer { font-size:7px; }.admin-modal { padding:21px 17px; } }
</style>
