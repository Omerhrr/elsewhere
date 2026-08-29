<template>
  <stack-layout class="section" paddingTop="24">
    <grid-layout columns="auto, *" columnsWidth="auto, *" marginBottom="16">
      <label col="0" text="◉" fontSize="34" class="gold" marginRight="14" verticalAlignment="center" />
      <stack-layout col="1">
        <label class="h3" :text="`${me?.profile.first_name ?? ''} ${me?.profile.last_name ?? ''}`" />
        <label class="caption" :text="me?.profile.email ?? ''" />
        <label class="caption" marginTop="2" :text="verificationLabel" />
      </stack-layout>
    </grid-layout>

    <label class="overline" text="ACCOUNT" marginBottom="8" />
    <stack-layout v-for="r in accountRows" :key="r.label" class="card border-soft" marginBottom="6" orientation="horizontal" padding="14" @tap="r.go()">
      <label :text="r.icon" fontSize="14" marginRight="12" verticalAlignment="center" />
      <label class="body flex-grow" fontSize="13.5" :text="r.label" />
      <label text="›" class="muted" verticalAlignment="center" />
    </stack-layout>

    <label class="overline" text="GROW WITH ELSEWHERE" marginBottom="8" marginTop="12" />
    <stack-layout class="card" @tap="openLP">
      <grid-layout columns="auto, *, auto">
        <label col="0" text="◆" fontSize="18" class="gold-2" marginRight="12" verticalAlignment="center" />
        <stack-layout col="1">
          <label class="body" fontWeight="600" text="Liquidity Provider" />
          <label class="caption" fontSize="11" textWrap="true" text="Put capital to work powering Elsewhere corridors" />
        </stack-layout>
        <label col="2" text="›" class="muted" verticalAlignment="center" />
      </grid-layout>
    </stack-layout>

    <ew-button label="Sign out" variant="danger" marginTop="16" @tap="signOut" />
  </stack-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useAuth, useData } from '../store'
import EwButton from '../components/EwButton.vue'
import SecurityScreen from './SecurityScreen.vue'
import NotificationsScreen from './NotificationsScreen.vue'
import LimitsScreen from './LimitsScreen.vue'
import SupportScreen from './SupportScreen.vue'
import LPEntryScreen from './LPEntryScreen.vue'
import VerificationScreen from './VerificationScreen.vue'

export default defineComponent({
  components: { EwButton },
  computed: {
    data() {
      return useData()
    },
    me() {
      return this.data.me
    },
    verificationLabel(): string {
      const v = this.me?.profile.verification ?? 'not_started'
      const map: Record<string, string> = {
        not_started: 'Verification: not started',
        in_progress: '● Verification in progress',
        verified: '✓ Verified',
        needs_info: 'Verification needs information',
        rejected: 'Verification rejected',
      }
      return map[v] ?? v
    },
    accountRows() {
      const nav = (c: unknown) => () => this.$navigateTo(c, { frame: 'main-frame' })
      return [
        { icon: '🛡', label: 'Verification', go: nav(VerificationScreen) },
        { icon: '🔒', label: 'Security & devices', go: nav(SecurityScreen) },
        { icon: '📏', label: 'Limits', go: nav(LimitsScreen) },
        { icon: '🔔', label: 'Notifications', go: nav(NotificationsScreen) },
        { icon: '🎧', label: 'Help & support', go: nav(SupportScreen) },
      ]
    },
  },
  methods: {
    openLP() {
      this.$navigateTo(LPEntryScreen, { frame: 'main-frame' })
    },
    signOut() {
      const auth = useAuth()
      auth.signOut()
    },
  },
})
</script>
