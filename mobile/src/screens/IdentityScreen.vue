<template>
  <Page actionBarHidden="true" class="page">
    <stack-layout padding="28" paddingTop="60">
      <label class="h2" text="Identity verification" marginBottom="4" />
      <label class="caption" fontSize="12" textWrap="true" text="Required by regulation. Most reviews complete in minutes." marginBottom="20" />

      <stack-layout class="card" marginBottom="16" padding="28">
        <label fontSize="34" textAlignment="center" text="🪪" marginBottom="10" />
        <label class="body" textAlignment="center" text="Photograph your document" marginBottom="4" />
        <label class="caption" fontSize="11.5" textAlignment="center" textWrap="true"
               text="Passport or national ID. We check authenticity and match it to a selfie." marginBottom="10" />
        <label class="caption warn" fontSize="10.5" textAlignment="center" text="Simulated capture in this prototype" />
      </stack-layout>

      <ew-button label="Submit documents" :busy="busy" @tap="submit" marginBottom="10" />
      <ew-button label="Skip for now" variant="ghost" @tap="skip" />
    </stack-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import Country from './CountryScreen.vue'

export default defineComponent({
  components: { EwButton },
  data: () => ({ busy: false }),
  methods: {
    async submit() {
      this.busy = true
      try { await api.submitVerification() } catch { /* ok */ }
      this.busy = false
      this.$navigateTo(Country, { clearHistory: true, frame: 'main-frame' })
    },
    skip() {
      this.$navigateTo(Country, { clearHistory: true, frame: 'main-frame' })
    },
  },
})
</script>
