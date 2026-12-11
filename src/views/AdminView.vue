<script setup>
import { inject } from 'vue'
import AdminUsers from '../components/AdminUsers.vue'
const { supabase, user, updateCurrentUser } = inject('praiseapp')
</script>

<template>
<AdminUsers :supabase="supabase" :current-user-id="user.id" @self-updated="updateCurrentUser" />
</template>
