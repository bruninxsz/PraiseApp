<script setup>
import { inject } from 'vue'
const { supabase, authMode, authName, authEmail, authPassword, authError, authNotice, authLoading, submitAuth, sendPasswordReset, enterDemo } = inject('praiseapp')
</script>

<template>
<main class="login-screen">
    <section class="login-panel">
      <a class="brand" href="#" aria-label="PraiseApp"><span class="brand-mark"><svg class="icon"><use href="#i-mic" /></svg></span><span>praise<span class="brand-light">app</span></span></a>
      <div class="login-form-wrap">
        <div class="eyebrow"><span class="eyebrow-dot"></span> SUA JORNADA COMEÇA AQUI</div>
        <h1>{{ authMode === 'login' ? 'Sua voz merece crescer.' : 'Vamos começar?' }}</h1>
        <p class="login-subtitle">{{ authMode === 'login' ? 'Entre na sua conta e continue evoluindo, um treino de cada vez.' : 'Crie sua conta e transforme sua prática em progresso.' }}</p>
        <form class="auth-form" @submit.prevent="submitAuth">
          <label v-if="authMode === 'register'" class="field-label" for="auth-name">Como podemos te chamar?</label>
          <div v-if="authMode === 'register'" class="input-wrap"><span class="input-leading">◌</span><input id="auth-name" v-model="authName" type="text" autocomplete="name" placeholder="Seu nome" maxlength="80" required /></div>
          <label class="field-label" for="auth-email">E-mail</label>
          <div class="input-wrap"><span class="input-leading">@</span><input id="auth-email" v-model="authEmail" type="email" autocomplete="email" placeholder="voce@email.com" required /></div>
          <div class="label-row"><label class="field-label" for="auth-password">Senha</label><button v-if="authMode === 'login'" class="text-button small" type="button" @click="sendPasswordReset">Esqueceu a senha?</button></div>
          <div class="input-wrap"><span class="input-leading lock-icon">⌑</span><input id="auth-password" v-model="authPassword" type="password" :autocomplete="authMode === 'register' ? 'new-password' : 'current-password'" placeholder="Mínimo de 6 caracteres" minlength="6" required /></div>
          <p v-if="authError" class="form-message error-message" role="alert">{{ authError }}</p>
          <p v-if="authNotice" class="form-message notice-message" role="status">{{ authNotice }}</p>
          <button class="button button-primary auth-submit" type="submit" :disabled="authLoading"><span>{{ authLoading ? 'Aguarde...' : authMode === 'login' ? 'Entrar na minha conta' : 'Criar minha conta' }}</span><svg class="icon"><use href="#i-arrow" /></svg></button>
        </form>
        <div v-if="!supabase" class="demo-divider"><span></span><small>ou</small><span></span></div>
        <button v-if="!supabase" class="button button-secondary demo-button" type="button" @click="enterDemo"><span class="demo-sparkle">✦</span> Explorar demonstração</button>
        <p v-if="authMode === 'register'" class="signup-role-note"><svg class="icon"><use href="#i-shield" /></svg> Novos cadastros recebem acesso de membro.</p>
        <p class="auth-switch">{{ authMode === 'login' ? 'Ainda não tem uma conta?' : 'Já tem uma conta?' }} <button class="text-button" type="button" @click="authMode = authMode === 'login' ? 'register' : 'login'; authError = ''; authNotice = ''">{{ authMode === 'login' ? 'Cadastrar-se' : 'Voltar ao login' }}</button></p>
        <p v-if="supabase" class="secure-note"><svg class="icon"><use href="#i-check" /></svg> Seus dados são salvos com segurança na sua conta.</p>
      </div>
      <footer class="login-footer"><span>© 2026 PraiseApp</span><span class="footer-links"><a href="#privacidade">Privacidade</a><a href="#ajuda">Ajuda</a></span></footer>
    </section>
    <aside class="login-art" aria-label="Painel de inspiração para canto">
      <div class="art-orbit orbit-one"></div><div class="art-orbit orbit-two"></div><div class="art-orbit orbit-three"></div>
      <div class="art-visual"><div class="art-note note-one">♪</div><div class="art-note note-two">♫</div><div class="art-wave"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></div><div class="art-disc"><div class="disc-inner"><svg class="icon"><use href="#i-mic" /></svg></div></div><div class="art-caption"><span>01 / PRÁTICA</span><b>Encontre sua voz.</b><small>Evolua no seu tempo.</small></div><div class="floating-stat"><span class="stat-icon"><svg class="icon"><use href="#i-flame" /></svg></span><span><small>Sequência atual</small><b>3 dias <span>↗</span></b></span></div></div>
      <div class="art-copy"><div class="art-quote-mark">“</div><p>O melhor treino é aquele que você faz. <em>Vamos nessa?</em></p><span>UM DIA DE CADA VEZ · UMA NOTA DE CADA VEZ</span></div>
      <div class="art-bottom"><span>FEITO PARA QUEM AMA CANTAR</span><span>BRASIL · 2026</span></div>
    </aside>
  </main>
</template>
