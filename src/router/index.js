import { createRouter, createWebHistory } from 'vue-router'
import { supabase } from '../lib/supabase'

const router = createRouter({
  history: createWebHistory(),
  routes: [
    { path: '/', redirect: { name: 'login' } },
    { path: '/login', name: 'login', component: () => import('../views/LoginView.vue') },
    { path: '/dashboard', name: 'dashboard', component: () => import('../views/DashboardView.vue'), meta: { requiresAuth: true } },
    { path: '/ranking', name: 'ranking', component: () => import('../views/RankingView.vue'), meta: { requiresAuth: true } },
    { path: '/train', name: 'train', component: () => import('../views/TrainView.vue'), meta: { requiresAuth: true } },
    { path: '/routines', name: 'routines', component: () => import('../views/TrainingRoutineView.vue'), meta: { requiresAuth: true } },
    { path: '/warmup', name: 'warmup', component: () => import('../views/WarmupView.vue'), meta: { requiresAuth: true } },
    { path: '/covers', name: 'covers', component: () => import('../views/CoversView.vue'), meta: { requiresAuth: true } },
    { path: '/admin', name: 'admin', component: () => import('../views/AdminView.vue'), meta: { requiresAuth: true, requiresAdmin: true } },
    { path: '/:pathMatch(.*)*', redirect: { name: 'login' } },
  ],
  scrollBehavior() {
    return { top: 0 }
  },
})

router.beforeEach(async (to) => {
  if (!supabase) {
    const demoSession = typeof sessionStorage !== 'undefined' && sessionStorage.getItem('praiseapp-demo-session') === 'true'
    if (to.name === 'login' && demoSession) return { name: 'dashboard' }
    if (to.meta.requiresAuth && !demoSession) return { name: 'login' }
    if (to.meta.requiresAdmin) return { name: 'dashboard' }
    return true
  }

  const { data } = await supabase.auth.getSession()
  const currentUser = data.session?.user
  if (!currentUser && to.meta.requiresAuth) return { name: 'login' }
  if (currentUser && to.name === 'login') return { name: 'dashboard' }

  if (to.meta.requiresAdmin && currentUser) {
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', currentUser.id)
      .maybeSingle()
    if (error || profile?.role !== 'admin') return { name: 'dashboard' }
  }

  return true
})

export default router
