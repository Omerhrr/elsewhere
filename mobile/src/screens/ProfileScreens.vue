<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="title" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <!-- ================= VERIFICATION (§43) ================= -->
          <template v-if="screen === 'verification'">
            <stack-layout class="card" marginBottom="12">
              <label :text="me?.profile.verification === 'verified' ? '✓' : me?.profile.verification === 'in_progress' ? '●' : '🪪'"
                     fontSize="30" textAlignment="center" marginBottom="8" />
              <label class="h3" textAlignment="center" :text="verifLabel" marginBottom="4" />
              <label class="caption" fontSize="11.5" textAlignment="center" textWrap="true"
                     :text="me?.profile.verification === 'not_started' ? 'Verify to unlock higher limits, cards and LP participation. Required by regulation — we keep internal compliance logic to ourselves.' : me?.profile.verification === 'in_progress' ? 'We\u2019re reviewing your documents. Most reviews complete within minutes — this screen updates automatically.' : 'All product limits unlocked. Thank you for keeping Elsewhere safe.'" />
            </stack-layout>
            <ew-button v-if="me?.profile.verification === 'not_started'" label="Submit verification documents" :busy="busy" @tap="verify" />
          </template>

          <!-- ================= SECURITY & DEVICES (§39–41) ================= -->
          <template v-else-if="screen === 'security'">
            <stack-layout class="card" marginBottom="12">
              <stack-layout orientation="horizontal" marginBottom="12" @tap="patchSecurity(!bio, undefined)">
                <stack-layout class="flex-grow">
                  <label class="body" text="Biometric unlock" />
                  <label class="caption" fontSize="10.5" text="Face or fingerprint for high-impact actions" />
                </stack-layout>
                <label :text="bio ? 'ON' : 'OFF'" class="gold-2" fontSize="12" fontWeight="700" verticalAlignment="center" />
              </stack-layout>
              <stack-layout orientation="horizontal" @tap="patchSecurity(undefined, !pass)">
                <stack-layout class="flex-grow">
                  <label class="body" text="6-digit passcode" />
                  <label class="caption" fontSize="10.5" text="Required for step-up verification" />
                </stack-layout>
                <label :text="pass ? 'ON' : 'OFF'" class="gold-2" fontSize="12" fontWeight="700" verticalAlignment="center" />
              </stack-layout>
            </stack-layout>

            <label class="overline" text="DEVICES & SESSIONS" marginBottom="8" />
            <stack-layout v-for="d in devices" :key="d.id" class="card border-soft" marginBottom="8" orientation="horizontal">
              <stack-layout class="flex-grow">
                <label class="body" fontSize="13.5" :text="d.name + (d.current ? '  · THIS DEVICE' : '')" />
                <label class="caption" fontSize="10.5" :text="`${d.platform} · ${d.location}`" textWrap="false" />
              </stack-layout>
              <button v-if="!d.current" text="Revoke" class="btn-danger" height="36" @tap="revoke(d.id)" />
            </stack-layout>
          </template>

          <!-- ================= NOTIFICATIONS (§77) ================= -->
          <template v-else-if="screen === 'notifications'">
            <stack-layout v-for="n in data.notifs" :key="n.id" :class="['card', 'border-soft']" marginBottom="8" opacity="100">
              <grid-layout columns="auto, *, auto">
                <label col="0" :text="catIcon(n.category)" fontSize="14" marginRight="12" verticalAlignment="center" />
                <stack-layout col="1">
                  <label class="body" fontWeight="600" fontSize="13" :text="n.title" textWrap="true" />
                  <label class="caption" fontSize="11.5" :text="n.body" textWrap="true" />
                </stack-layout>
                <label col="2" :text="n.read ? '' : '●'" class="gold" fontSize="10" verticalAlignment="center" />
              </grid-layout>
            </stack-layout>
            <label v-if="data.notifs.length === 0" class="caption" textAlignment="center" text="All quiet — money, security and system updates land here." textWrap="true" />
          </template>

          <!-- ================= LIMITS (§44) ================= -->
          <template v-else-if="screen === 'limits'">
            <stack-layout v-for="l in me?.limits ?? []" :key="l.id" class="card border-soft" marginBottom="8">
              <grid-layout columns="*, auto" marginBottom="6">
                <label col="0" class="body" fontSize="13" :text="l.label" />
                <label col="1" class="tnum caption" :text="`${fmt(l.used, 'USD')} / ${fmt(l.cap, 'USD')}`" />
              </grid-layout>
              <stack-layout :style="{ backgroundColor: '#16294a', height: '6', borderRadius: '3' }">
                <stack-layout :style="{ backgroundColor: pctOf(l) > 80 ? '#e05c5c' : pctOf(l) > 50 ? '#d9a441' : '#3ecf8e', height: '6', borderRadius: '3', width: `${Math.max(2, pctOf(l))}%` }" />
              </stack-layout>
              <label class="caption" fontSize="9.5" :text="`${l.resets} · current limit, may adjust with account level`" marginTop="6" />
            </stack-layout>
          </template>

          <!-- ================= SUPPORT (§45–47) ================= -->
          <template v-else-if="screen === 'support'">
            <label class="overline" text="YOUR CASES" marginBottom="8" />
            <stack-layout v-for="c in data.cases" :key="c.id" class="card border-soft" marginBottom="8" @tap="openCase(c.id)">
              <label class="body" fontWeight="600" fontSize="13" :text="`#${c.id.slice(-6).toUpperCase()} · ${c.subject}`" textWrap="false" />
              <label class="caption" fontSize="11" :text="c.status" />
            </stack-layout>
            <label v-if="data.cases.length === 0" class="caption" textWrap="true" marginBottom="12"
                   text="No open cases. When something needs a human, open one here — transaction context attaches automatically." />

            <label class="overline" text="OPEN A NEW CASE" marginBottom="8" marginTop="10" />
            <stack-layout class="card">
              <ew-field label="Describe your issue" v-model="caseSubject" hint="What happened?" marginBottom="10" />
              <ew-button label="Open support case" :busy="busy" @tap="openSupportCase" />
            </stack-layout>
          </template>
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'
import CaseDetailScreen from './CaseDetailScreen.vue'

const TITLES: Record<string, string> = {
  verification: 'Verification',
  security: 'Security & devices',
  notifications: 'Notifications',
  limits: 'Limits',
  support: 'Help & support',
}

export default defineComponent({
  components: { EwButton, EwField },
  props: { screen: { type: String, required: true } },
  data: () => ({
    busy: false,
    caseSubject: '',
    devices: [] as { id: string; name: string; platform: string; last_active: number; location: string; trusted: boolean; current: boolean }[],
    bio: false,
    pass: false,
  }),
  async created() {
    this.bio = this.data.me?.security.biometrics ?? false
    this.pass = this.data.me?.security.passcode_set ?? false
    if (this.screen === 'security') {
      try { this.devices = (await api.devices()).devices } catch { /* ignore */ }
    }
  },
  computed: {
    data() {
      return useData()
    },
    me() {
      return this.data.me
    },
    title(): string {
      return TITLES[this.screen] ?? 'Elsewhere'
    },
    verifLabel(): string {
      const map: Record<string, string> = { not_started: 'Not started', in_progress: '● In progress', verified: '✓ Verified', needs_info: 'Needs information', rejected: 'Rejected' }
      return map[this.me?.profile.verification ?? 'not_started']
    },
  },
  methods: {
    fmt,
    catIcon(c: string): string {
      const map: Record<string, string> = { money: '💰', security: '🔒', cards: '💳', payments: '🧾', lp: '◆', account: '👤', system: '⚠' }
      return map[c] ?? '•'
    },
    pctOf(l: { used: number; cap: number }): number {
      return Math.min(100, Math.round((l.used / l.cap) * 100))
    },
    async verify() {
      this.busy = true
      try { await api.submitVerification(); this.data.refresh() } catch { /* ignore */ }
      this.busy = false
    },
    async patchSecurity(bio: boolean | undefined, pass: boolean | undefined) {
      if (bio !== undefined) this.bio = bio
      if (pass !== undefined) this.pass = pass
      try { await api.patchSecurity({ biometrics: bio, passcode_set: pass }) } catch { /* ignore */ }
    },
    async revoke(id: string) {
      try {
        await api.revokeDevice(id)
        this.devices = this.devices.filter((d) => d.id !== id)
      } catch { /* ignore */ }
    },
    async openSupportCase() {
      if (!this.caseSubject.trim()) return
      this.busy = true
      try {
        await api.openCase({ subject: this.caseSubject, category: 'general' })
        this.caseSubject = ''
        this.data.refresh()
      } catch { /* ignore */ }
      this.busy = false
    },
    openCase(id: string) {
      this.$navigateTo(CaseDetailScreen, { frame: 'main-frame', props: { caseId: id } })
    },
  },
})
</script>
