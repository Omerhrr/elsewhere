<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="`${currency} Account`" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="20">
          <label class="overline" text="AVAILABLE" />
          <label class="tnum" fontSize="32" fontWeight="700" color="#f4efe6" :text="fmt(acct?.available ?? 0, currency)" marginBottom="12" />

          <!-- §8.1 balance semantics: Total = Available + Held + Pending -->
          <stack-layout class="card">
            <bal-row label="Available" hint="Ready to use right now" :value="fmt(acct?.available ?? 0, currency)" />
            <stack-layout class="divider" margin="0 0" />
            <bal-row label="Held" hint="Authorization holds & pending captures" :value="fmt(acct?.held ?? 0, currency)" warn="true" />
            <stack-layout class="divider" />
            <bal-row label="Pending" hint="On its way — not yet usable" :value="fmt(acct?.pending ?? 0, currency)" warn="true" />
            <stack-layout class="divider" />
            <bal-row label="Total" hint="Available + Held + Pending" :value="fmt(total, currency)" bold="true" />
          </stack-layout>

          <grid-layout columns="*,10,*" marginTop="14" marginBottom="10">
            <ew-button col="0" label="Send" variant="ghost" @tap="go(SendScreen)" />
            <ew-button col="2" label="Receive" variant="ghost" @tap="go(ReceiveScreen)" />
          </grid-layout>
          <grid-layout columns="*,10,*" marginBottom="10">
            <ew-button col="0" label="Convert" variant="ghost" @tap="go(ConvertScreen)" />
            <ew-button col="2" label="Add money" variant="ghost" @tap="go(AddMoneyScreen)" />
          </grid-layout>
          <ew-button label="Withdraw" variant="ghost" @tap="go(WithdrawScreen)" />

          <label class="overline" text="ACTIVITY" marginBottom="8" marginTop="16" />
          <stack-layout v-for="t in rows" :key="t.id" class="card border-soft" marginBottom="8" @tap="goTxn(t.id)">
            <grid-layout columns="*, auto">
              <stack-layout col="0">
                <label class="body" fontSize="13.5" :text="t.counterparty" textWrap="false" />
                <label class="caption" fontSize="10.5" :text="t.counterparty_detail || t.type" textWrap="false" />
              </stack-layout>
              <stack-layout col="1" horizontalAlignment="right">
                <label class="tnum" fontSize="13.5" fontWeight="700" textAlignment="right"
                       :class="t.direction === 'in' ? 'pos' : 'ivory'"
                       :text="fmt(t.amount, t.currency, t.direction === 'in')" />
                <ew-status :status="t.status" />
              </stack-layout>
            </grid-layout>
          </stack-layout>
        </stack-layout>
      </scroll-view>

      <stack-layout row="2" />
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwButton from '../components/EwButton.vue'
import EwStatus from '../components/EwStatus.vue'
import BalRow from './BalRow.vue'
import SendScreen from './SendScreen.vue'
import ReceiveScreen from './ReceiveScreen.vue'
import ConvertScreen from './ConvertScreen.vue'
import AddMoneyScreen from './AddMoneyScreen.vue'
import WithdrawScreen from './WithdrawScreen.vue'
import TransactionDetailScreen from './TransactionDetailScreen.vue'

export default defineComponent({
  components: { EwButton, EwStatus, ReviewRow },
  props: { currency: { type: String, required: true } },
  computed: {
    data() {
      return useData()
    },
    acct() {
      return this.data.accounts.find((a) => a.currency === this.currency)
    },
    total(): number {
      const a = this.acct
      return (a?.available ?? 0) + (a?.held ?? 0) + (a?.pending ?? 0)
    },
    rows() {
      return this.data.txns.filter((t) => t.currency === this.currency || t.fx?.from_currency === this.currency).slice(0, 10)
    },
  },
  methods: {
    fmt,
    go(component: unknown) {
      this.$navigateTo(component, { frame: 'main-frame' })
    },
    goTxn(id: string) {
      this.$navigateTo(TransactionDetailScreen, { frame: 'main-frame', props: { txnId: id } })
    },
  },
})
</script>
