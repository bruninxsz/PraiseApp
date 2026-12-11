<script setup>
import { provide } from 'vue'
import { usePraiseApp } from './composables/usePraiseApp'
import IconSprite from './components/IconSprite.vue'

const app = usePraiseApp()
provide('praiseapp', app)
const { authReady, activePage, navItems, posts, isAdmin, openTraining, currentName, initials, supabase, logout, pageTitles, todayLabel, notify, coverComposer, isLoading, toast } = app
</script>
<template>
  <IconSprite />
  <RouterView v-slot="{ Component, route: currentRoute }">
    <div v-if="!authReady" class="loading-overlay"><span class="loading-spinner"></span><p>Preparando seu espaço...</p></div>
    <component :is="Component" v-else-if="currentRoute.name === 'login'" />
    <div v-else class="app-shell">
      <aside class="sidebar">
        <RouterLink class="brand sidebar-brand" :to="{ name: 'dashboard' }"><span class="brand-mark"><svg class="icon"><use href="#i-mic" /></svg></span><span>praise<span class="brand-light">app</span></span></RouterLink>
        <div class="workspace-label">ESPAÇO DE PRÁTICA</div>
        <nav class="side-nav" aria-label="Navegação principal">
          <RouterLink v-for="item in navItems" :key="item.id" :to="{ name: item.id }" class="nav-link" :class="{ active: activePage === item.id }">
            <svg class="icon"><use :href="`#i-${item.icon}`" /></svg><span>{{ item.label }}</span><span v-if="item.id === 'covers'" class="nav-badge">{{ posts.length }}</span>
          </RouterLink>
          <RouterLink v-if="isAdmin" :to="{ name: 'admin' }" class="nav-link admin-nav-link" :class="{ active: activePage === 'admin' }"><svg class="icon"><use href="#i-shield" /></svg><span>Administração</span></RouterLink>
        </nav>
        <div class="sidebar-spacer"></div>
        <div class="sidebar-encouragement"><span class="encouragement-icon"><svg class="icon"><use href="#i-sparkles" /></svg></span><b>Seu progresso importa.</b><p>Cada minuto de prática conta.</p><button type="button" @click="openTraining()">Fazer um treino <svg class="icon"><use href="#i-arrow" /></svg></button></div>
        <div class="sidebar-profile"><div class="avatar avatar-blue">{{ initials }}</div><div class="profile-info"><b>{{ currentName }}</b><small>{{ supabase ? 'Conta PraiseApp' : 'Modo demonstração' }}</small></div><button class="icon-button logout-button" type="button" aria-label="Sair da conta" title="Sair" @click="logout"><svg class="icon"><use href="#i-logout" /></svg></button></div>
      </aside>

      <div class="main-column">
        <header class="topbar"><div class="breadcrumb"><span>PAINEL</span><span class="crumb-slash">/</span><b>{{ pageTitles[activePage][0] }}</b></div><div class="topbar-right"><span class="top-date">{{ todayLabel }}</span><button class="icon-button notification-button" aria-label="Notificações" type="button" @click="notify('Você está em dia com suas notificações.')"><svg class="icon"><use href="#i-bell" /></svg><i></i></button><div class="avatar avatar-small">{{ initials }}</div></div></header>
        <main class="page-content">
          <div class="page-heading"><div><p class="eyebrow page-eyebrow"><span class="eyebrow-dot"></span>{{ pageTitles[activePage][0].toUpperCase() }}</p><h1>{{ pageTitles[activePage][0] }}</h1><p class="page-subtitle">{{ activePage === 'dashboard' ? `Olá, ${currentName.split(' ')[0]}. Que bom ter você por aqui.` : pageTitles[activePage][1] }}</p></div><button v-if="activePage !== 'covers' && activePage !== 'warmup' && activePage !== 'admin' && activePage !== 'routines'" class="button button-primary heading-action" type="button" @click="openTraining()"><svg class="icon"><use href="#i-plus" /></svg> Registrar treino</button><button v-if="activePage === 'covers'" class="button button-primary heading-action" type="button" @click="coverComposer = !coverComposer"><svg class="icon"><use href="#i-plus" /></svg> Publicar cover</button></div>
          <component :is="Component" />
          <div class="page-footer"><span>FEITO PARA SUA VOZ <i>✦</i></span><span>PAUSE. RESPIRE. CANTE.</span></div>
        </main>
      </div>
      <div v-if="isLoading" class="loading-overlay"><span class="loading-spinner"></span><p>Preparando seu espaço...</p></div>
      <div v-if="toast" class="toast-message" role="status"><svg class="icon"><use href="#i-check" /></svg>{{ toast }}</div>
    </div>
  </RouterView>
</template>
