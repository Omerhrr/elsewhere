<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Provide liquidity" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="20">
          <stack-layout class="card" marginBottom="14">
            <label class="body" fontWeight="700" :text="pool?.name ?? 'Pool'" marginBottom="8" />
            <grid-layout columns="*,8,*,8,*">
              <stack-layout col="0" :style="{ backgroundColor: '#0b1830', borderRadius: '8', padding: '8' }">
                <label class="tnum body" fontSize="12" fontWeight="700" textAlignment="center" :text="`${Math.round((pool?.utilization ?? 0) * 100)}%`" />
                <label class="caption" fontSize="9" textAlignment="center" text="Utilization" />
              </stack-layout>
              <stack-layout col="2" :style="{ backgroundColor: '#0b1830', borderRadius: '8', padding: '8' }">
                <label class="tnum gold-2" fontSize="12" fontWeight="700" textAlignment="center" :text="`${((pool?.indicative_yield ?? 0) * 100).toFixed(1)}%`" />
                <label class="caption" fontSize="9" textAlignment="center" text="Indicative" />
              </stack-layout>
              <stack-layout col="4" :style="{ backgroundColor: '#0b1830', borderRadius: '8', padding: '8' }">
                <label class="tnum body" fontSize="12" fontWeight="700" textAlignment="center" :text="fmt(free, pool?.currency ?? 'USD')" />
                <label class="caption" fontSize="9" textAlignment="center" text="Free liquidity" />
              </stack-layout>
            </grid-layout>
          </stack-layout>

          <label class="tnum" fontSize="36" fontWeight="700" color="#f4efe6" textAlignment="center"
                 :text="`${symbol}${amountStr || '0.00'}`" />
          <label class="caption" textAlignment="center" :text="`Available ${pool?.currency ?? ''}: ${fmt(acct?.available ?? 0, pool?.currency ?? 'USD')}`" marginBottom="8" />
          <label v-if="amount > 0" class="caption" fontSize="11.5" textAlignment="center" textWrap="true" marginBottom="10"
                 :text="`Estimated first-year economics at current yield: ${fmt(Math.round(amount * (pool?.indicative_yield ?? 0)), pool?.currency ?? 'USD')} — indicative, not guaranteed.`" />

          <stack-layout class="card">
            <label class="body" fontWeight="600" text="What happens to your money" marginBottom="6" />
            <label class="caption" fontSize="11.5" textWrap="true" marginBottom="4" :text="`1. It leaves your ${pool?.currency} available balance immediately.`" />
            <label class="caption" fontSize="11.5" textWrap="true" marginBottom="4" text="2. It's committed to the corridor pool — separate from your balances." />
            <label class="caption" fontSize="11.5" textWrap="true" marginBottom="4" text="3. Earnings accrue from real corridor usage." />
            <label class="caption" fontSize="11.5" textWrap="true" text="4. Withdraw any time — immediate when free liquidity exists, queued when it doesn't." />
          </stack-layout>
          <label v-if="err" class="caption neg" :text="err" textWrap="true" marginTop="10" />
        </stack-layout>
      </scroll-view>

      <stack-layout row="2" class="section" paddingBottom="20">
        <ew-button :label="`Confirm · Provide ${fmt(amount, pool?.currency ?? 'USD')}`" :isEnabled="amount > 0 && amount <= (acct?.available ?? 0)" :busy="busy" @tap="submit" />
      </stack-layout>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import { fmt, CURRENCIES } from '../services/money'
import EwButton from '../components/EwButton.vue'
import LPPositionScreen from './LPPositionScreen.vue'

export default defineComponent({
  components: { EwButton },
  props: { poolId: { type: String, required: true } },
  data: () => ({ amountStr: '', busy: false, err: '' }),
  computed: {
    data() {
      return useData()
    },
    pool() {
      return this.data.pools.find((p) => p.id === this.poolId)
    },
    acct() {
      return this.data.accounts.find((a) => a.currency === this.pool?.currency && a.status === 'active')
    },
    amount(): number {
      return Math.round(parseFloat(this.amountStr || '0') * 100)
    },
    symbol(): string {
      return CURRENCIES[this.pool?.currency ?? 'USD']?.symbol ?? ''
    },
    free(): number {
      const p = this.pool
      return p ? Math.round(p.tvl * (1 - p.utilization)) : 0
    },
  },
  methods: {
    fmt,
    async submit() {
      if (!this.pool || this.amount <= 0) return
      this.busy = true
      this.err = ''
      try {
        await api.lpDeposit({ pool_id: this.poolId, amount: this.amount })
        useData().refresh()
        const positions = await api.lpPositions()
        const mine = positions.positions.find((p) => p.pool_id === this.poolId)
        if (mine) this.$navigateTo(LPPositionScreen, { frame: 'main-frame', props: { positionId: mine.id } })
      } catch (e) {
        this.err = e instanceof Error ? e.message : 'Could not provide liquidity.'
      } finally {
        this.busy = false
      }
    },
  },
})
</script>
