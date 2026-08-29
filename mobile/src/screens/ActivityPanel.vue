<template>
  <stack-layout class="section" paddingTop="24">
    <grid-layout columns="*, auto" marginBottom="14">
      <label col="0" class="h3" text="Activity" />
      <label col="1" text="⌕" class="gold-2" fontSize="17" verticalAlignment="center" @tap="openSearch" />
    </grid-layout>

    <!-- filters §17 -->
    <scroll-view orientation="horizontal" marginBottom="12">
      <stack-layout orientation="horizontal">
        <label v-for="f in filters" :key="f.id" :text="f.label" fontSize="12" padding="8 14"
               :class="filter === f.id ? 'gold-2' : 'muted'"
               :style="[filter === f.id ? { borderColor: 'rgba(201,169,110,0.6)' } : { borderColor: 'rgba(201,169,110,0.16)' }]"
               style="border-width:1;border-radius:999;margin-right:8" @tap="filter = f.id" />
      </stack-layout>
    </scroll-view>

    <stack-layout v-for="t in filtered" :key="t.id" class="card" marginBottom="8" @tap="goTxn(t.id)">
      <grid-layout columns="auto, *, auto">
        <label col="0" :text="iconOf(t)" fontSize="14" marginRight="12" verticalAlignment="center"
               :class="t.direction === 'in' ? 'pos' : 'gold'" />
        <stack-layout col="1">
          <label class="body" fontSize="13.5" :text="t.counterparty" textWrap="false" />
          <label class="caption" fontSize="10.5" :text="t.counterparty_detail || t.type" textWrap="false" />
        </stack-layout>
        <stack-layout col="2" horizontalAlignment="right">
          <label class="tnum" fontSize="13.5" fontWeight="700" textAlignment="right"
                 :class="t.direction === 'in' ? 'pos' : 'ivory'"
                 :text="fmt(t.amount, t.currency, t.direction === 'in')" />
          <ew-status :status="t.status" />
        </stack-layout>
      </grid-layout>
    </stack-layout>
    <label v-if="filtered.length === 0" class="caption" textAlignment="center" textWrap="true"
           text="Nothing here yet — try another filter, or move some money to see it appear." />
  </stack-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwStatus from '../components/EwStatus.vue'
import TransactionDetailScreen from './TransactionDetailScreen.vue'
import SearchScreen from './SearchScreen.vue'
import { Txn } from '../services/api'

export default defineComponent({
  components: { EwStatus },
  data: () => ({
    filter: 'all',
    filters: [
      { id: 'all', label: 'All' },
      { id: 'payments', label: 'Payments' },
      { id: 'transfers', label: 'Transfers' },
      { id: 'fx', label: 'FX' },
      { id: 'card', label: 'Cards' },
      { id: 'deposits', label: 'Deposits' },
      { id: 'withdrawals', label: 'Withdrawals' },
    ],
  }),
  computed: {
    data() {
      return useData()
    },
    filtered(): Txn[] {
      const f = this.filter
      const all = this.data.txns
      if (f === 'all') return all
      const map: Record<string, string[]> = {
        payments: ['merchant', 'receive'],
        transfers: ['send'],
        fx: ['convert'],
        card: ['card', 'refund'],
        deposits: ['deposit'],
        withdrawals: ['withdraw'],
      }
      const types = map[f]
      return types ? all.filter((t) => types.includes(t.type)) : all
    },
  },
  methods: {
    fmt,
    iconOf(t: Txn): string {
      const map: Record<string, string> = { send: '↑', receive: '↓', convert: '⇄', card: '▣', deposit: '+', withdraw: '−', refund: '↺', merchant: '▣' }
      return map[t.type] ?? '•'
    },
    goTxn(id: string) {
      this.$navigateTo(TransactionDetailScreen, { frame: 'main-frame', props: { txnId: id } })
    },
    openSearch() {
      this.$navigateTo(SearchScreen, { frame: 'main-frame' })
    },
  },
})
</script>
