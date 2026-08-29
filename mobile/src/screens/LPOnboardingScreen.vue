<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="back" />
        <label class="title" :text="`LP onboarding · ${step + 1}/${total}`" verticalAlignment="center" />
      </stack-layout>

      <stack-layout row="1" class="section" paddingBottom="8">
        <stack-layout :style="{ backgroundColor: '#16294a', height: '4', borderRadius: '2' }">
          <stack-layout :style="{ backgroundColor: '#c9a96e', height: '4', borderRadius: '2', width: `${((step + 1) / total) * 100}%` }" />
        </stack-layout>
      </stack-layout>

      <scroll-view row="2">
        <stack-layout class="section" paddingTop="12" paddingBottom="12">
          <!-- learn steps §50 -->
          <template v-if="step < LEARN.length">
            <label class="overline gold" text="LEARN" marginBottom="6" />
            <label class="h2" fontSize="20" :text="LEARN[step].title" textWrap="true" marginBottom="8" />
            <label class="caption" fontSize="13" :text="LEARN[step].body" textWrap="true" />
          </template>

          <template v-else-if="step === LEARN.length">
            <label class="overline gold" text="ELIGIBILITY" marginBottom="6" />
            <label class="h2" fontSize="20" text="Confirm you're eligible" marginBottom="10" />
            <label class="caption" fontSize="12.5" text="✓ Identity verified (tier 2)" marginBottom="4" />
            <label class="caption" fontSize="12.5" text="✓ Residing in a supported country" marginBottom="4" />
            <label class="caption" fontSize="12.5" text="✓ Funding from your own Elsewhere balances" marginBottom="14" />
            <check-row v-model="eligibility" text="All of the above are true for me." />
          </template>

          <template v-else-if="step === LEARN.length + 1">
            <label class="overline gold" text="RISK DISCLOSURES" marginBottom="6" />
            <label class="h2" fontSize="20" text="Understand the risks" marginBottom="10" />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="4" text="• Utilization risk — during high demand, withdrawals queue until liquidity frees up." />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="4" text="• Market & FX exposure — pools serve specific currency corridors." />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="4" text="• Counterparty & partner exposure — settlement depends on partner rails." />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="14" text="• Potential loss — pool-level shortfalls can reduce capital. Indicative yields are historical, not guaranteed." />
            <check-row v-model="risk" text="I've read and understood the risk disclosure." />
          </template>

          <template v-else>
            <label class="overline gold" text="TERMS" marginBottom="6" />
            <label class="h2" fontSize="20" text="Pool terms" marginBottom="10" />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="4" text="• Earnings share pool revenue pro-rata after costs and adjustments." />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="4" text="• Withdrawals respect pool free liquidity — immediate or queued, never falsely instant." />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="4" text="• Your position is distinct from your account balances." />
            <label class="caption" fontSize="12" textWrap="true" marginBottom="14" text="• Economics shown are estimates; the ledger remains the source of truth." />
            <check-row v-model="terms" text="I accept the pool terms and LP risk disclosure." />
          </template>
        </stack-layout>
      </scroll-view>

      <stack-layout row="3" class="section" paddingBottom="20">
        <ew-button v-if="step < LEARN.length" :label="step === 0 ? 'Begin' : 'Next'" @tap="step++" />
        <ew-button v-else-if="step === total - 1" label="Enable Liquidity Provider" :isEnabled="terms" :busy="busy" @tap="finish" />
        <ew-button v-else label="Next" :isEnabled="canContinue" @tap="step++" />
      </stack-layout>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import LPPoolsScreen from './LPPoolsScreen.vue'

const LEARN = [
  { title: 'Liquidity powers every transfer', body: 'When someone sends or converts money on Elsewhere, pooled liquidity completes the transaction instantly. As a Liquidity Provider, your capital is pooled per currency and used to serve those corridors.' },
  { title: 'You earn from real usage', body: 'The pool earns fees from conversions and transfers. After applicable costs and adjustments, earnings are shared pro-rata across providers in the pool. Indicative yields are historical — not guaranteed.' },
  { title: 'This is different from your balance', body: 'LP capital is not an ordinary account balance. It is committed to the pool, carries utilization and withdrawal-availability risk, and can lose value in stress scenarios.' },
  { title: 'Withdrawals respect pool liquidity', body: 'You can request withdrawal any time. If the pool has free liquidity, it settles immediately. If utilization is high, your request queues until liquidity frees up.' },
]

const CheckRow = defineComponent({
  props: { modelValue: { type: Boolean, default: false }, text: { type: String, required: true } },
  emits: ['update:modelValue'],
  template: `
    <stack-layout orientation="horizontal" @tap="$emit('update:modelValue', !modelValue)" class="card border-soft" padding="14">
      <label :text="modelValue ? '☑' : '☐'" fontSize="16" class="gold-2" marginRight="10" verticalAlignment="center" />
      <label class="caption" fontSize="12" :text="text" textWrap="true" verticalAlignment="center" />
    </stack-layout>
  `,
})

export default defineComponent({
  components: { EwButton, CheckRow },
  data: () => ({
    step: 0,
    eligibility: false,
    risk: false,
    terms: false,
    busy: false,
    LEARN,
  }),
  computed: {
    total(): number {
      return LEARN.length + 3
    },
    canContinue(): boolean {
      if (this.step === LEARN.length) return this.eligibility
      if (this.step === LEARN.length + 1) return this.risk
      return true
    },
  },
  methods: {
    back() {
      if (this.step === 0) this.$navigateBack()
      else this.step--
    },
    async finish() {
      this.busy = true
      try {
        await api.lpOnboarding()
        useData().refresh()
        this.$navigateTo(LPPoolsScreen, { clearHistory: true, frame: 'main-frame' })
      } catch { /* ignore */ }
      this.busy = false
    },
  },
})
</script>
