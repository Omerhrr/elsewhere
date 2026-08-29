<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="pool?.name ?? 'Position'" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <label class="overline" text="CURRENT VALUE" />
          <grid-layout columns="auto, auto" marginBottom="12">
            <label col="0" class="tnum" fontSize="32" fontWeight="700" color="#f4efe6" :text="fmt(current, currency)" />
            <label col="1" class="pos ew-accrue" fontSize="11" fontWeight="700" text="● accruing" marginLeft="10" verticalAlignment="center" />
          </grid-layout>

          <stack-layout class="card">
            <bal-row label="Contributed principal" :value="fmt(principal, currency)" />
            <stack-layout class="divider" />
            <bal-row label="Realized earnings" :value="fmt(earned, currency)" />
            <stack-layout class="divider" />
            <bal-row label="Unrealized (estimating)" :value="fmt(unrealized, currency)" />
            <stack-layout class="divider" />
            <bal-row label="Status" value="Active" />
          </stack-layout>

          <stack-layout class="card" marginTop="12" marginBottom="12">
            <label class="body" fontWeight="600" text="How you earn (§54)" marginBottom="6" />
            <label class="caption" fontSize="11.5" textWrap="true"
                   text="Gross pool revenue − applicable costs − adjustments = LP economics, shared pro-rata. The indicative yield shown is historical — not a promise." />
          </stack-layout>

          <grid-layout columns="*,10,*" marginBottom="16">
            <ew-button col="0" label="Withdraw liquidity" @tap="withdraw" />
            <ew-button col="2" label="Add more" variant="ghost" @tap="addMore" />
          </grid-layout>

          <label class="overline" text="LP HISTORY" marginBottom="8" />
          <stack-layout v-for="t in txns" :key="t.id" class="card border-soft" marginBottom="6">
            <grid-layout columns="*, auto">
              <stack-layout col="0">
                <label class="body" fontSize="12.5" fontWeight="600" :text="t.type.replace('_', ' ')" textWrap="false" />
                <label class="caption" fontSize="10.5" :text="t.note || t.status" textWrap="false" />
              </stack-layout>
              <label col="1" class="tnum" fontSize="13" fontWeight="700"
                     :class="t.type === 'deposit' ? 'pos' : 'ivory'"
                     :text="fmt(t.amount, currency)" verticalAlignment="center" />
            </grid-layout>
          </stack-layout>
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwButton from '../components/EwButton.vue'
import BalRow from './BalRow.vue'
import LPWithdrawScreen from './LPWithdrawScreen.vue'
import LPDepositScreen from './LPDepositScreen.vue'

export default defineComponent({
  components: { EwButton, BalRow },
  props: { positionId: { type: String, required: true } },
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
    current(): number {
      return (this.pos?.principal ?? 0) + (this.pos?.earned ?? 0) + (this.pos?.unrealized ?? 0)
    },
    principal(): number {
      return this.pos?.principal ?? 0
    },
    earned(): number {
      return this.pos?.earned ?? 0
    },
    unrealized(): number {
      return this.pos?.unrealized ?? 0
    },
    txns() {
      return this.data.lpTxns.filter((t) => t.position_id === this.positionId).slice(0, 10)
    },
  },
  methods: {
    fmt,
    withdraw() {
      this.$navigateTo(LPWithdrawScreen, { frame: 'main-frame', props: { positionId: this.positionId } })
    },
    addMore() {
      this.$navigateTo(LPDepositScreen, { frame: 'main-frame', props: { poolId: this.pos?.pool_id ?? '' } })
    },
  },
})
</script>

<style scoped>
.ew-accrue {
  animation-name: pulse;
  animation-duration: 1.6s;
  animation-iteration-count: infinite;
}
@keyframes pulse {
  0% { opacity: 0.4; }
  50% { opacity: 1; }
  100% { opacity: 0.4; }
}
</style>
