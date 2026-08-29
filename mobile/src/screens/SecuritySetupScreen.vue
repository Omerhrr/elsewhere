<template>
  <Page actionBarHidden="true" class="page">
    <stack-layout padding="28" paddingTop="60">
      <label class="h2" text="Set your security" marginBottom="4" />
      <label class="caption" fontSize="12" textWrap="true" text="Progressive security — strengthen it any time in Profile." marginBottom="20" />

      <stack-layout v-for="row in rows" :key="row.title" class="card" marginBottom="10" orientation="horizontal" @tap="row.on = !row.on">
        <stack-layout class="flex-grow">
          <label class="body" :text="row.title" />
          <label class="caption" fontSize="11.5" textWrap="true" :text="row.body" />
        </stack-layout>
        <label :text="row.on ? 'ON' : 'OFF'" class="gold-2" fontSize="12" verticalAlignment="center" fontWeight="700" />
      </stack-layout>

      <ew-button label="Continue" :busy="busy" @tap="next" />
    </stack-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import EwButton from '../components/EwButton.vue'
import Identity from './IdentityScreen.vue'

export default defineComponent({
  components: { EwButton },
  data: () => ({
    busy: false,
    rows: [
      { title: 'Device binding', body: 'This device becomes your trusted key.', on: true },
      { title: 'Biometric unlock', body: 'Face or fingerprint for high-impact actions.', on: true },
      { title: '6-digit passcode', body: 'Fallback for step-up verification.', on: false },
    ],
  }),
  methods: {
    async next() {
      this.busy = true
      try {
        await api.patchSecurity({ biometrics: this.rows[1].on, passcode_set: this.rows[2].on })
      } catch { /* non-blocking */ }
      this.busy = false
      this.$navigateTo(Identity, { clearHistory: true, frame: 'main-frame' })
    },
  },
})
</script>
