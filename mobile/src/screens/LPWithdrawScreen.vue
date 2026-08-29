<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Withdraw liquidity" verticalAlignment="center" />
      </stack-layout>

      <!-- done state (§56) -->
      <stack-layout v-if="done !== null" row="1" padding="28" verticalAlignment="center">
        <label :text="done ? '✓' : '⏳'" fontSize="44" textAlignment="center" :class="done ? 'pos' : 'warn'" marginBottom="14" />
        <label class="h3" textAlignment="center" :text="done ? 'Withdrawal executing' : 'Withdrawal requested'" marginBottom="10" />
        <label class="caption" fontSize="12.5" textAlignment="center" textWrap="true"
               :text="done ? 'Free pool liquidity detected — your funds settle back to your balance momentarily.' : 'Pool utilization is high. Your request is queued and will execute the moment liquidity frees up. Never promised instant when it isn\u2019t.'" />
        <ew-button label="Done" variant="ghost" marginTop="24" @tap="finish" />
      </stack-layout>

      <template v-else>
        <scroll-view row="1">
          <stack-layout class="section" paddingTop="16" paddingBottom="20">
            <label class="tnum" fontSize="36" fontWeight="700" color="#f4efe6" textAlignment="center"
                   :text="`${symbol}${amountStr || '0.00'}`" />
            <label class="caption" textAlignment="center" :text="`Committed principal: ${fmt(principal, currency)}`" marginBottom="14" />

            <stack-layout class="card">
              <grid-layout columns="*, auto" marginBottom="10">
                <label col="0" class="caption" text="Pool free liquidity" />
                <label col="1" class="tnum body" fontSize="13" :text="fmt(free, currency)" />
              </grid-layout>
              <stack-layout class="divider" marginBottom="10" />
              <grid-layout columns="*, auto">
                <label col="0" class="caption" text="Availability" />
                <label col="1" fontSize="13" fontWeight="700"
                       :class="amount === 0 ? 'muted' : immediate ? 'pos' : 'warn'"
                       :text="amount === 0 ? '—' : immediate ? 'Immediately available' : 'Queued — utilization high'" />
              </grid-layout>
            </stack-layout>
            <label v-if="err" class="caption neg" :text="err" textWrap="true" marginTop="10" />
            <label class="caption" fontSize="10.5" textWrap="true" marginTop="8"
                   text="Sensitive LP operations carry stronger confirmation — step-up auth applies before execution (§76)." />
          </stack-layout>
        </scroll-view>

        <stack-layout row="2" class="section" paddingBottom="20">
          <ew-button :label="`Confirm withdrawal of ${fmt(amount, currency)}`" :isEnabled="amount > 0 && amount <= principal" :busy="busy" @tap="submit" />
        </stack-layout>
      </template>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import { fmt, CURRENCIES } from '../services/money'
import EwButton from '../components/EwButton.vue'
import HomeScreen from './HomeScreen.vue'

export default defineComponent({
  components: { EwButton },
  props: { positionId: { type: String, required: true } },
  data: () => ({ amountStr: '', busy: false, err: '', done: null as boolean | null }),
  computed: {
    data() {
      return useData()
    },
    pos() {
      return this.data.lpPositions.find((p) => p.id === this.positionId)
    },
    pool() {
      return this.data.pools.find((p) => p.id === this.pos?.pool_id)
    },
    currency(): string {
      return this.pos?.currency ?? 'USD'
    },
    symbol(): string {
      return CURRENCIES[this.currency]?.symbol ?? ''
    },
    principal(): number {
      return this.pos?.principal ?? 0
    },
    amount(): number {
      return Math.round(parseFloat(this.amountStr || '0') * 100)
    },
    free(): number {
      const p = this.pool
      return p ? Math.round(p.tvl * (1 - p.utilization)) : 0
    },
    immediate(): boolean {
      return this.amount <= this.free
    },
  },
  methods: {
    fmt,
    async submit() {
      this.busy = true
      this.err = ''
      try {
        const w = await api.lpWithdraw({ position_id: this.positionId, amount: this.amount })
        this.done = w.status === 'pending'
        this.data.refresh()
      } catch (e) {
        this.err = e instanceof Error ? e.message : 'Withdrawal failed.'
      } finally {
        this.busy = false
      }
    },
    finish() {
      this.$navigateTo(HomeScreen, { clearHistory: true, frame: 'main-frame' })
    },
  },
})
</script>
