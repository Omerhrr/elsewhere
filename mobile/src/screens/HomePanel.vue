<template>
  <stack-layout class="section" paddingTop="24">
    <!-- header §7.1 -->
    <grid-layout columns="*, auto, auto" marginBottom="18">
      <stack-layout col="0">
        <label class="caption" :text="`${greeting},`" />
        <label class="h3" :text="me?.profile.first_name ?? 'there'" />
      </stack-layout>
      <label col="1" text="🔔" fontSize="16" verticalAlignment="center" marginRight="12" @tap="goNotifications">
        <span class="gold-2" />
      </label>
      <label col="2" text="◉" fontSize="20" class="gold" verticalAlignment="center" />
    </grid-layout>

    <!-- §79 banners -->
    <stack-layout v-if="state === 'restricted'" class="card bg-neg" marginBottom="12">
      <label class="neg" fontSize="12.5" fontWeight="700" text="! Some features are temporarily unavailable." textWrap="true" />
      <label class="caption" fontSize="11.5" textWrap="true" text="We're reviewing your account. Your money is safe." />
    </stack-layout>
    <stack-layout v-if="state === 'incident'" class="card bg-warn" marginBottom="12">
      <label class="warn" fontSize="12.5" fontWeight="700" text="● Some transfers may be delayed." textWrap="true" />
      <label class="caption" fontSize="11.5" textWrap="true" text="A partner rail is slower than usual. Statuses update automatically." />
    </stack-layout>

    <!-- total value §7.2 -->
    <label class="overline" text="TOTAL ESTIMATED VALUE" />
    <label class="tnum" fontSize="34" fontWeight="700" color="#f4efe6" :text="totalText" />
    <label class="caption" fontSize="10" text="Aggregated display value — not a separate balance." marginBottom="18" />

    <!-- quick actions §7.4 -->
    <grid-layout columns="*,8,*,8,*,8,*" marginBottom="8">
      <stack-layout v-for="a in primary" :key="a.label" :col="a.col" class="card border-soft" padding="14" @tap="a.go()">
        <label :text="a.icon" class="gold" fontSize="16" marginBottom="4" />
        <label :text="a.label" fontSize="11" color="#f4efe6" />
      </stack-layout>
    </grid-layout>
    <grid-layout columns="*,8,*,8,*" marginBottom="18">
      <stack-layout v-for="a in secondary" :key="a.label" :col="a.col" class="card border-soft" padding="12" @tap="a.go()">
        <label :text="a.label" fontSize="11.5" color="#8f9bb3" textAlignment="center" />
      </stack-layout>
    </grid-layout>

    <!-- currency accounts §7.3 -->
    <label class="overline" text="CURRENCY ACCOUNTS" marginBottom="8" />
    <stack-layout v-for="a in activeAccounts" :key="a.id" class="card" marginBottom="8" @tap="openAccount(a.currency)">
      <grid-layout columns="auto, *, auto" columnsWidth="auto, *, auto">
        <label col="0" :text="flagOf(a.currency)" fontSize="18" marginRight="12" verticalAlignment="center" />
        <stack-layout col="1">
          <label class="body" fontWeight="700" :text="a.currency" />
          <label class="caption" :text="nameOf(a.currency)" />
        </stack-layout>
        <stack-layout col="2" horizontalAlignment="right" verticalAlignment="center">
          <label class="tnum body" fontWeight="700" textAlignment="right" :text="fmt(a.available, a.currency)" />
          <label v-if="a.held > 0 || a.pending > 0" class="caption warn" fontSize="10" textAlignment="right"
                 :text="heldPendingText(a)" />
        </stack-layout>
      </grid-layout>
    </stack-layout>
    <stack-layout v-for="c in comingSoon" :key="c" class="card" marginBottom="8" opacity="0.55">
      <grid-layout columns="auto, *, auto">
        <label col="0" :text="flagOf(c)" fontSize="18" marginRight="12" />
        <label col="1" class="body" fontWeight="700" :text="c" verticalAlignment="center" />
        <label col="2" class="caption" text="Coming soon" verticalAlignment="center" />
      </grid-layout>
    </stack-layout>

    <!-- recent activity §7.5 -->
    <label class="overline" text="RECENT ACTIVITY" marginBottom="8" marginTop="10" />
    <stack-layout v-for="t in recent" :key="t.id" class="card" marginBottom="8" @tap="goTxn(t.id)">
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
    <label v-if="recent.length === 0" class="caption" textAlignment="center" text="No activity yet — money you move appears here." textWrap="true" />
  </stack-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData, useUi } from '../store'
import MerchantScreen from './MerchantScreen.vue'
import { fmt, totalUSD, CURRENCIES } from '../services/money'
import EwStatus from '../components/EwStatus.vue'
import AccountScreen from './AccountScreen.vue'
import SendScreen from './SendScreen.vue'
import ReceiveScreen from './ReceiveScreen.vue'
import ConvertScreen from './ConvertScreen.vue'
import AddMoneyScreen from './AddMoneyScreen.vue'
import WithdrawScreen from './WithdrawScreen.vue'
import TransactionDetailScreen from './TransactionDetailScreen.vue'
import NotificationsScreen from './NotificationsScreen.vue'

export default defineComponent({
  components: { EwStatus },
  computed: {
    data() {
      return useData()
    },
    me() {
      return this.data.me
    },
    state(): string {
      return this.me?.home_state ?? 'normal'
    },
    greeting(): string {
      const h = new Date().getHours()
      return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'
    },
    totalText(): string {
      return fmt(totalUSD(this.data.accounts), 'USD') + '  USD equiv.'
    },
    activeAccounts() {
      return this.data.accounts.filter((a) => a.status !== 'coming_soon')
    },
    comingSoon(): string[] {
      return this.data.accounts.filter((a) => a.status === 'coming_soon').map((a) => a.currency)
    },
    recent() {
      return this.data.txns.slice(0, 5)
    },
    primary() {
      return [
        { label: 'Send', icon: '↑', col: 0, go: () => this.$navigateTo(SendScreen, { frame: 'main-frame' }) },
        { label: 'Receive', icon: '↓', col: 2, go: () => this.$navigateTo(ReceiveScreen, { frame: 'main-frame' }) },
        { label: 'Convert', icon: '⇄', col: 4, go: () => this.$navigateTo(ConvertScreen, { frame: 'main-frame' }) },
        { label: 'Pay', icon: '▣', col: 6, go: () => this.$navigateTo(MerchantLazy, { frame: 'main-frame' }) },
      ]
    },
    secondary() {
      return [
        { label: 'Add money', col: 0, go: () => this.$navigateTo(AddMoneyScreen, { frame: 'main-frame' }) },
        { label: 'Withdraw', col: 2, go: () => this.$navigateTo(WithdrawScreen, { frame: 'main-frame' }) },
        { label: 'Cards', col: 4, go: () => useUi().setTab('cards') },
      ]
    },
  },
  methods: {
    fmt,
    flagOf(c: string): string {
      return CURRENCIES[c]?.flag ?? '🏳'
    },
    nameOf(c: string): string {
      return CURRENCIES[c]?.name ?? c
    },
    heldPendingText(a: { held: number; pending: number; currency: string }): string {
      const parts: string[] = []
      if (a.held > 0) parts.push(`held ${fmt(a.held, a.currency)}`)
      if (a.pending > 0) parts.push(`pending ${fmt(a.pending, a.currency)}`)
      return parts.join(' · ')
    },
    iconOf(t: { type: string; direction: string }): string {
      const map: Record<string, string> = { send: '↑', receive: '↓', convert: '⇄', card: '▣', deposit: '+', withdraw: '−', refund: '↺', merchant: '▣' }
      return map[t.type] ?? '•'
    },
    openAccount(ccy: string) {
      this.$navigateTo(AccountScreen, { frame: 'main-frame', props: { currency: ccy } })
    },
    goTxn(id: string) {
      this.$navigateTo(TransactionDetailScreen, { frame: 'main-frame', props: { txnId: id } })
    },
    goNotifications() {
      this.$navigateTo(NotificationsScreen, { frame: 'main-frame' })
    },
  },
const MerchantLazy = MerchantScreen
})
</script>
