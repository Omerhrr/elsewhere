<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Identity verification" verticalAlignment="center" />
      </stack-layout>
      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <label class="h3" :text="stateTitle" textWrap="true" marginBottom="6" />
          <label class="caption" fontSize="12" :text="stateBody" textWrap="true" marginBottom="14" />

          <stack-layout class="card" marginBottom="12">
            <review-row label="Tier" :value="`KYC tier ${me?.profile?.kyc_tier ?? 0}`" />
            <review-row label="Status" :value="me?.profile?.verification ?? 'not_started'" />
          </stack-layout>

          <ew-button v-if="me?.profile?.verification !== 'verified' && me?.profile?.verification !== 'in_progress'"
                     label="Submit verification" variant="gold" @tap="submit" />
          <label v-if="me?.profile?.verification === 'in_progress'" class="caption" fontSize="11" textWrap="true"
                 text="Most reviews complete within a few minutes. This screen updates itself — you can close it safely." />

          <stack-layout class="card" marginTop="12">
            <label class="body" fontWeight="700" text="What unlocks" marginBottom="8" />
            <label class="caption" fontSize="11.5" textWrap="true" text="✓ Tier 1 — account ready, standard limits"
                   marginBottom="4" />
            <label class="caption" fontSize="11.5" textWrap="true" text="✓ Tier 2 — full product limits, higher daily sending"
                   marginBottom="4" />
            <label class="caption" fontSize="11.5" textWrap="true" text="✓ LP access — liquidity provisioning (§48)" />
          </stack-layout>
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import ReviewRow from './ReviewRow.vue'

export default defineComponent({
  components: { EwButton, ReviewRow },
  computed: {
    data() {
      return useData()
    },
    me() {
      return this.data.me
    },
    stateTitle(): string {
      const v = this.me?.profile?.verification
      if (v === 'verified') return '✓ You are verified'
      if (v === 'in_progress') return '● Review in progress'
      return 'Verify your identity'
    },
    stateBody(): string {
      const v = this.me?.profile?.verification
      if (v === 'verified') return 'All product limits are unlocked. We never ask for documents again unless regulations change.'
      if (v === 'in_progress') return 'We are reviewing your documents. Your money stays available while we do.'
      return 'A quick ID check unlocks every limit. Most people finish in under two minutes.'
    },
  },
  methods: {
    async submit() {
      try {
        await api.submitVerification()
        this.data.refresh()
      } catch { /* ignore */ }
    },
  },
})
</script>
