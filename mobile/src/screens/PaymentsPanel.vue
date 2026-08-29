<template>
  <stack-layout class="section" paddingTop="24">
    <label class="h3" text="Payments" marginBottom="2" />
    <label class="caption" text="Everything money can do, in one place." marginBottom="16" />

    <grid-layout columns="*,10,*" marginBottom="10">
      <stack-layout v-for="a in left" :key="a.label" :col="a.col" class="card" padding="16" @tap="a.go()">
        <label :text="a.icon" class="gold" fontSize="17" marginBottom="6" />
        <label class="body" fontSize="13.5" fontWeight="600" :text="a.label" />
        <label class="caption" fontSize="10.5" textWrap="true" :text="a.desc" />
      </stack-layout>
    </grid-layout>
  </stack-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import SendScreen from './SendScreen.vue'
import ReceiveScreen from './ReceiveScreen.vue'
import ConvertScreen from './ConvertScreen.vue'
import MerchantScreen from './MerchantScreen.vue'
import AddMoneyScreen from './AddMoneyScreen.vue'
import WithdrawScreen from './WithdrawScreen.vue'
import RecipientsScreen from './RecipientsScreen.vue'

export default defineComponent({
  computed: {
    left() {
      const nav = (c: unknown) => () => this.$navigateTo(c, { frame: 'main-frame' })
      return [
        { label: 'Send', icon: '↑', desc: 'To Elsewhere users or any bank', col: 0, go: nav(SendScreen) },
        { label: 'Receive', icon: '↓', desc: 'Account details & requests', col: 2, go: nav(ReceiveScreen) },
        { label: 'Convert', icon: '⇄', desc: 'Live quotes, guaranteed 60s', col: 0, go: nav(ConvertScreen) },
        { label: 'Pay merchant', icon: '▣', desc: 'QR & payment links', col: 2, go: nav(MerchantScreen) },
        { label: 'Add money', icon: '＋', desc: 'Bank, card, local rails', col: 0, go: nav(AddMoneyScreen) },
        { label: 'Withdraw', icon: '−', desc: 'Payout to your bank', col: 2, go: nav(WithdrawScreen) },
        { label: 'Recipients', icon: '☰', desc: 'Saved & external', col: 0, go: nav(RecipientsScreen) },
      ]
    },
  },
})
</script>
