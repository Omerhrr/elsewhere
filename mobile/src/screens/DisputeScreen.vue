<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Report a problem" verticalAlignment="center" />
      </stack-layout>
      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <label class="caption" fontSize="11.5" marginBottom="12" textWrap="true"
                 :text="txn ? `${fmt(txn.amount, txn.currency)} · ${txn.counterparty} · ${txn.reference}` : ''" />

          <label class="overline" text="WHAT WENT WRONG?" marginBottom="8" />
          <stack-layout v-for="c in categories" :key="c.key" class="card" marginBottom="8"
                        :style="chosen === c.key ? 'border-color: #c9a96e' : ''" @tap="chosen = c.key">
            <stack-layout orientation="horizontal">
              <label :class="chosen === c.key ? 'gold-2' : 'body'" fontWeight="700" :text="chosen === c.key ? '●' : '○'" marginRight="8" />
              <label :class="chosen === c.key ? 'gold-2' : 'body'" :text="c.label" flex-grow="1" textWrap="true" />
            </stack-layout>
          </stack-layout>

          <ew-field label="Tell us more (optional)" hint="Anything the network should know" v-model="description" />

          <ew-button label="Open dispute" variant="gold" @tap="submit" />
          <label class="caption" fontSize="10.5" textAlignment="center" marginTop="10" textWrap="true"
                 text="The card network investigates. You can add evidence and follow progress at any time — refunds are issued as separate credits, never by editing history (§29)." />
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
import DisputeDetailScreen from './DisputeDetailScreen.vue'

const CATEGORIES = [
  { key: 'fraudulent', label: "I didn't make this payment" },
  { key: 'unauthorized', label: "I don't recognize this merchant" },
  { key: 'duplicate_charge', label: 'I was charged twice' },
  { key: 'merchant_error', label: 'I was charged the wrong amount' },
  { key: 'not_received', label: 'I never received what I paid for' },
  { key: 'other', label: 'Something else went wrong' },
]

export default defineComponent({
  components: { EwButton, EwField },
  props: { txnId: { type: String, required: true } },
  data() {
    return { chosen: '', description: '', categories: CATEGORIES }
  },
  computed: {
    data() {
      return useData()
    },
    txn() {
      return this.data.txns.find((t) => t.id === this.txnId)
    },
  },
  methods: {
    fmt,
    async submit() {
      if (!this.chosen) return
      try {
        const d = await api.openDispute({
          txn_id: this.txnId,
          category: this.chosen,
          description: this.description.trim(),
        })
        this.data.refresh()
        this.$navigateTo(DisputeDetailScreen, { frame: 'main-frame', props: { disputeId: (d as any).id } })
      } catch { /* surfaced via case list */ }
    },
  },
})
</script>
