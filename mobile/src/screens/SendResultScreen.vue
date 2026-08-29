<template>
  <Page actionBarHidden="true" class="page">
    <stack-layout padding="28" verticalAlignment="center">
      <label :text="glyph" :fontSize="44" textAlignment="center" marginBottom="14" :class="statusClass" />
      <label class="h3" textAlignment="center" :text="title" marginBottom="6" />
      <label class="tnum gold" fontSize="26" fontWeight="700" textAlignment="center" :text="amountText" marginBottom="4" />
      <label class="caption" textAlignment="center" :text="detail" textWrap="false" marginBottom="14" />
      <label class="caption" fontSize="12.5" textAlignment="center" :text="body" textWrap="true" marginBottom="14" />
      <ew-status :status="status" />

      <stack-layout v-if="inFlight" class="card bg-warn" marginTop="18">
        <label class="caption" fontSize="11.5" textWrap="true" color="#d9a441"
               text="This screen updates automatically — the server is authoritative. Do not retry; retrying can create a duplicate payment." />
      </stack-layout>

      <ew-button label="View transaction details" marginTop="24" @tap="viewDetails" />
      <ew-button label="Done" variant="ghost" @tap="$navigateBack" />
    </stack-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwButton from '../components/EwButton.vue'
import EwStatus from '../components/EwStatus.vue'
import TransactionDetailScreen from './TransactionDetailScreen.vue'

export default defineComponent({
  components: { EwButton, EwStatus },
  props: {
    txnId: { type: String, required: true },
    name: { type: String, default: '' },
    detail: { type: String, default: '' },
  },
  computed: {
    data() {
      return useData()
    },
    txn() {
      return this.data.txns.find((t) => t.id === this.txnId)
    },
    status(): string {
      return this.txn?.status ?? 'processing'
    },
    glyph(): string {
      const s = this.status
      return s === 'completed' ? '✓' : s === 'failed' ? '!' : s === 'unknown' ? '?' : '●'
    },
    statusClass(): string {
      const s = this.status
      return s === 'completed' ? 'pos' : s === 'failed' ? 'neg' : s === 'unknown' ? 'unknown' : 'warn'
    },
    title(): string {
      const s = this.status
      return s === 'completed' ? 'Sent' : s === 'failed' ? 'Transfer failed' : s === 'unknown' ? 'Status is being confirmed' : 'Transfer processing'
    },
    amountText(): string {
      return this.txn ? fmt(this.txn.amount, this.txn.currency) : '…'
    },
    body(): string {
      const s = this.status
      if (s === 'completed') return 'The money is on its way.'
      if (s === 'failed') return this.txn?.failure_reason ?? 'The transfer could not be completed.'
      if (s === 'unknown') return 'We don\u2019t yet have final confirmation from the payment rail. Your transaction remains protected while we reconcile it.'
      return 'Your money is safe. We\u2019re waiting for confirmation from the payment partner.'
    },
    inFlight(): boolean {
      return ['processing', 'pending', 'unknown'].includes(this.status)
    },
  },
  methods: {
    viewDetails() {
      this.$navigateTo(TransactionDetailScreen, { frame: 'main-frame', props: { txnId: this.txnId } })
    },
  },
})
</script>
