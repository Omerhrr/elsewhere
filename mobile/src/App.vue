<template>
  <Frame id="main-frame">
    <Welcome v-if="!auth.authed" />
    <Home v-else-if="auth.obDone" />
    <VerifyContact v-else />
  </Frame>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useAuth } from './store'
import Welcome from './screens/WelcomeScreen.vue'
import Home from './screens/HomeScreen.vue'
import VerifyContact from './screens/VerifyContactScreen.vue'

export default defineComponent({
  components: { Welcome, Home, VerifyContact },
  computed: {
    auth() {
      return useAuth()
    },
  },
  created() {
    // resume mid-onboarding when a token exists but onboarding isn't finished
    if (this.auth.authed && !this.auth.obDone) {
      this.$navigateTo(VerifyContact, { clearHistory: true })
    }
  },
})
</script>
