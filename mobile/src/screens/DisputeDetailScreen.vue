<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="`Dispute · ${dispute?.category_label ?? '…'}`" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <template v-if="dispute">
            <label class="pill" :class="statusClass" :text="statusText" />
            <label v-if="dispute.transaction" class="caption" fontSize="12" marginTop="8" textWrap="true"
                   :text="`${dispute.transaction.amount_label} ${dispute.transaction.currency} · ${dispute.transaction.counterparty} · ${dispute.transaction.reference}`" />

            <stack-layout class="card" marginTop="14">
              <label class="overline" text="INVESTIGATION" marginBottom="8" />
              <stack-layout v-for="(u, i) in dispute.updates" :key="i" marginBottom="10">
                <stack-layout orientation="horizontal">
                  <label class="caption gold-2" :text="u.by" flex-grow="1" />
                  <label class="caption" fontSize="9.5" :text="when(u.at)" />
                </stack-layout>
                <label class="body" fontSize="12.5" :text="u.text" textWrap="true" />
              </stack-layout>
            </stack-layout>

            <stack-layout class="card" marginTop="12">
              <label class="body" fontWeight="700" text="What happens now" marginBottom="8" />
              <label class="caption" fontSize="11" textWrap="true"
                     text="Refundable categories issue a provisional credit as a separate linked transaction — the original payment row is never edited (§29). If the merchant proves fulfillment, the charge stands and we tell you why." />
            </stack-layout>
          </template>
          <label v-else class="caption" text="Loading dispute…" />
        </stack-layout>
      </scroll-view>

      <stack-layout row="2" class="section" paddingTop="6" paddingBottom="14" v-if="dispute && actionable">
        <ew-field label="Add evidence" hint="Photos come in the full build — describe them for now" v-model="message" />
          <stack-layout orientation="horizontal">
            <stack-layout flex-grow="1" marginRight="6">
              <ew-button label="Send" variant="gold" @tap="send" />
            </stack-layout>
            <stack-layout flex-grow="1" v-if="dispute.status === 'open' || dispute.status === 'investigating'">
              <ew-button label="Withdraw" variant="ghost" @tap="withdraw" />
            </stack-layout>
          </stack-layout>
      </stack-layout>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, Dispute } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'

export default defineComponent({
  components: { EwButton, EwField },
  props: { disputeId: { type: String, required: true } },
  data() {
    return { dispute: null as Dispute | null, message: '' }
  },
  computed: {
    data() {
      return useData()
    },
    actionable(): boolean {
      return !!this.dispute && !['resolved_refund', 'resolved_rejected', 'withdrawn'].includes(this.dispute.status)
    },
    statusText(): string {
      const map: Record<string, string> = {
        open: '● Received',
        investigating: '● Investigating',
        awaiting_partner: '● Waiting on the network',
        resolved_refund: '✓ Resolved — refund issued',
        resolved_rejected: '✓ Closed — charge stands',
        withdrawn: 'Withdrawn',
      }
      return map[this.dispute?.status ?? ''] ?? '…'
    },
    statusClass(): string {
      const s = this.dispute?.status
      if (s === 'resolved_refund') return 'pill-done'
      if (s === 'resolved_rejected' || s === 'withdrawn') return 'pill-neg'
      return 'pill-processing'
    },
  },
  async mounted() {
    await this.load()
  },
  methods: {
    when(at: number): string {
      return new Date(at).toLocaleTimeString()
    },
    async load() {
      try {
        this.dispute = await api.dispute(this.disputeId)
      } catch { /* ignore */ }
    },
    async send() {
      const text = this.message.trim()
      if (!text || !this.dispute) return
      try {
        this.dispute = await api.disputeMessage(this.dispute.id, text)
        this.message = ''
        this.data.refresh()
      } catch { /* ignore */ }
    },
    async withdraw() {
      if (!this.dispute) return
      try {
        this.dispute = await api.cancelDispute(this.dispute.id)
        this.data.refresh()
      } catch { /* ignore */ }
    },
  },
})
</script>
