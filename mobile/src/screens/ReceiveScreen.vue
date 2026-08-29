<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Receive" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="20">
          <grid-layout columns="*,8,*" marginBottom="14">
            <button :col="0" text="Account details" :class="['btn-chip', tab === 'details' ? 'chip-on' : '']" @tap="tab = 'details'" />
            <button :col="2" text="Payment request" :class="['btn-chip', tab === 'request' ? 'chip-on' : '']" @tap="tab = 'request'" />
          </grid-layout>

          <label class="overline" text="CURRENCY" marginBottom="6" />
          <grid-layout columns="*,8,*,8,*" marginBottom="16">
            <button v-for="c in ccys" :key="c" :col="colOf(c)" :text="c"
                    :class="['btn-chip', ccy === c ? 'chip-on' : '']" @tap="ccy = c" />
          </grid-layout>

          <template v-if="tab === 'details'">
            <stack-layout class="card">
              <label class="overline" :text="`${ccy} ACCOUNT DETAILS`" marginBottom="10" />
              <review-row label="Account holder" value="Elsewhere Europe B.V. (FBO)" />
              <review-row label="Account number" :value="acctNo" />
              <review-row :label="ccy === 'EUR' ? 'BIC' : 'Routing'" :value="routing" />
              <review-row label="Bank" :value="bankName" />
              <stack-layout class="divider" margin="10 0" />
              <label class="caption" fontSize="11" textWrap="true"
                     text="Money sent to these details lands directly in your balance. Elsewhere users can also send to your @handle instantly." />
            </stack-layout>

            <stack-layout class="card" marginTop="12">
              <label class="body" fontWeight="600" text="Expecting money?" marginBottom="6" />
              <label class="caption" fontSize="11.5" textWrap="true"
                     text="For demo purposes you can simulate an incoming Elsewhere payment and watch the pipeline — ledger credit, notification, activity — light up." marginBottom="10" />
              <ew-button :label="`Simulate incoming ${fmt(150000, ccy)} (demo)`" :busy="busy" @tap="simulate" />
            </stack-layout>
          </template>

          <template v-else>
            <ew-field label="From whom" v-model="reqName" hint="Maya Chen" marginBottom="12" />
            <ew-field :label="`Amount (${ccy})`" v-model="reqAmount" hint="500.00" numeric="true" marginBottom="12" />
            <ew-button label="Create payment request" :busy="busy" @tap="request" marginBottom="10" />
            <label class="caption" fontSize="11" textWrap="true" text="Requests expire in 7 days and deep-link into a pre-filled payment for the payer." />
          </template>
        </stack-layout>
      </scroll-view>

      <stack-layout row="2" />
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
import ReviewRow from './ReviewRow.vue'

export default defineComponent({
  components: { EwButton, EwField, ReviewRow },
  data: () => ({
    tab: 'details',
    ccy: 'USD',
    ccys: ['USD', 'EUR', 'NGN'],
    reqName: '',
    reqAmount: '',
    busy: false,
  }),
  computed: {
    acctNo(): string {
      return this.ccy === 'USD' ? '8842 1193 0042' : this.ccy === 'EUR' ? 'DE89 3704 0044 0532 0130 00' : '0123 4567 88'
    },
    routing(): string {
      return this.ccy === 'USD' ? '026073150' : this.ccy === 'EUR' ? 'COBADEFFXXX' : 'GTBNG LA'
    },
    bankName(): string {
      return this.ccy === 'USD' ? 'Community Federal Savings Bank' : this.ccy === 'EUR' ? 'Solarisbank AG' : 'GTBank'
    },
  },
  methods: {
    fmt,
    colOf(c: string): number {
      return this.ccys.indexOf(c) * 2
    },
    async simulate() {
      this.busy = true
      try {
        await api.incoming({ currency: this.ccy, amount: 150000 })
        useData().refresh()
      } catch { /* ignore */ }
      this.busy = false
    },
    async request() {
      const amount = Math.round(parseFloat(this.reqAmount || '0') * 100)
      if (!this.reqName.trim() || amount <= 0) return
      this.busy = true
      try {
        await api.paymentRequest({ name: this.reqName, currency: this.ccy, amount })
        this.reqName = ''
        this.reqAmount = ''
        useData().refresh()
      } catch { /* ignore */ }
      this.busy = false
    },
  },
})
</script>

<style scoped>
.btn-chip {
  background-color: #0b1830;
  color: #8f9bb3;
  border-radius: 12;
  font-size: 12.5;
  font-weight: 600;
  height: 38;
}
.chip-on {
  background-color: #c9a96e;
  color: #0a1628;
}
</style>
