<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="typeLabel" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <label class="tnum" fontSize="32" fontWeight="700" textAlignment="center"
                 :class="txn?.direction === 'in' ? 'pos' : 'ivory'"
                 :text="txn ? fmt(txn.amount, txn.currency, txn.direction === 'in') : '…'" />
          <stack-layout orientation="horizontal" marginTop="8" marginBottom="4" horizontalAlignment="center">
            <ew-status :status="txn?.status ?? 'processing'" />
          </stack-layout>
          <label class="caption" textAlignment="center" :text="dateText" />
          <label class="body" textAlignment="center" fontWeight="600" :text="txn?.counterparty ?? ''" marginTop="4" />
          <label class="caption" textAlignment="center" :text="txn?.counterparty_detail ?? ''" marginBottom="14" />

          <!-- §37 in-flight guidance -->
          <stack-layout v-if="inFlight" class="card bg-warn" marginBottom="12">
            <label class="warn" fontSize="12.5" fontWeight="700" :text="txn?.status === 'unknown' ? '? We are confirming the result.' : '● Still in flight.'" marginBottom="4" />
            <label class="caption" fontSize="11.5" textWrap="true"
                   :text="txn?.status === 'unknown' ? 'Do not retry unless instructed — retrying can create a duplicate payment. We reconcile automatically.' : 'Your money is protected while the payment partner confirms. This screen updates itself.'" />
          </stack-layout>
          <stack-layout v-if="txn?.status === 'failed'" class="card bg-neg" marginBottom="12">
            <label class="neg" fontSize="12.5" fontWeight="700" text="! Payment failed" marginBottom="4" />
            <label class="caption" fontSize="11.5" textWrap="true" :text="txn.failure_reason ?? 'The payment could not be completed.'" />
          </stack-layout>

          <stack-layout class="card">
            <review-row label="Status" :value="statusLabel" />
            <review-row label="Reference" :value="txn?.reference ?? ''" />
            <template v-if="txn?.fx">
              <review-row label="Original amount" :value="fmt(txn.fx.source_amount, txn.fx.from_currency)" />
              <review-row label="Settles in" :value="fmt(txn.amount, txn.currency)" />
              <review-row label="FX rate" :value="`1 ${txn.fx.from_currency} = ${txn.fx.rate.toFixed(4)} ${txn.fx.to_currency}`" />
            </template>
            <review-row v-if="(txn?.fee ?? 0) > 0" label="Fee" :value="fmt(txn!.fee, txn?.fx?.from_currency ?? txn?.currency ?? 'USD')" />
            <review-row label="Funding currency" :value="txn?.fx?.from_currency ?? txn?.currency ?? ''" />
          </stack-layout>

          <!-- §19 timeline -->
          <stack-layout class="card" marginTop="12">
            <label class="body" fontWeight="700" text="Timeline" marginBottom="10" />
            <stack-layout v-for="(s, i) in txn?.timeline ?? []" :key="i" marginBottom="12" orientation="horizontal">
              <label :text="s.state === 'done' ? '✓' : s.state === 'active' ? '●' : s.state === 'failed' ? '!' : '·'"
                     fontSize="12" fontWeight="700" marginRight="10"
                     :class="s.state === 'done' ? 'pos' : s.state === 'active' ? 'warn' : s.state === 'failed' ? 'neg' : 'muted'" />
              <stack-layout class="flex-grow">
                <label :class="s.state === 'queued' ? 'caption' : 'body'" fontSize="13" :text="s.label" textWrap="false" />
                <label v-if="s.note" class="caption" fontSize="10.5" :text="s.note" textWrap="true" />
              </stack-layout>
            </stack-layout>
          </stack-layout>

          <!-- actions -->
          <ew-button v-if="canRefund" label="Simulate merchant refund (demo)" variant="ghost" marginTop="14" @tap="refund" />
          <ew-button v-if="canDispute" label="Report a problem with this payment" variant="ghost" marginTop="10" @tap="dispute" />
          <ew-button label="Get support" variant="ghost" marginTop="10" @tap="support" />
          <label class="caption" fontSize="10.5" textAlignment="center" textWrap="true" marginTop="8"
                 text="Support cases attach this transaction automatically — you never have to paste an ID." />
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
import EwStatus from '../components/EwStatus.vue'
import EwButton from '../components/EwButton.vue'
import ReviewRow from './ReviewRow.vue'
import SupportScreen from './SupportScreen.vue'
import DisputeScreen from './DisputeScreen.vue'

export default defineComponent({
  components: { EwStatus, EwButton, ReviewRow },
  props: { txnId: { type: String, required: true } },
  computed: {
    data() {
      return useData()
    },
    txn() {
      return this.data.txns.find((t) => t.id === this.txnId)
    },
    typeLabel(): string {
      const map: Record<string, string> = {
        send: 'Transfer', receive: 'Received', convert: 'Conversion', card: 'Card payment',
        deposit: 'Deposit', withdraw: 'Withdrawal', refund: 'Refund', merchant: 'Payment',
      }
      return map[this.txn?.type ?? ''] ?? 'Transaction'
    },
    statusLabel(): string {
      const map: Record<string, string> = { completed: '✓ Completed', processing: '● Processing', pending: '● Pending', unknown: '? Being confirmed', failed: '! Failed', held: '◌ Held' }
      return map[this.txn?.status ?? ''] ?? '…'
    },
    dateText(): string {
      const t = this.txn
      return t ? new Date(t.completed_at ?? t.created_at).toLocaleString() : ''
    },
    inFlight(): boolean {
      return ['processing', 'pending', 'unknown'].includes(this.txn?.status ?? '')
    },
    canRefund(): boolean {
      return this.txn?.status === 'completed' && ['card', 'merchant'].includes(this.txn?.type ?? '') && this.txn?.direction === 'out'
    },
    canDispute(): boolean {
      return this.txn?.status === 'completed' && ['card', 'merchant'].includes(this.txn?.type ?? '') && this.txn?.direction === 'out'
    },
  },
  methods: {
    fmt,
    async refund() {
      if (!this.txn) return
      try {
        await api.refundSim(this.txn.id)
        this.data.refresh()
      } catch { /* ignore */ }
    },
    support() {
      this.$navigateTo(SupportScreen, { frame: 'main-frame' })
    },
    dispute() {
      this.$navigateTo(DisputeScreen, { frame: 'main-frame', props: { txnId: this.txnId } })
    },
  },
})
</script>
