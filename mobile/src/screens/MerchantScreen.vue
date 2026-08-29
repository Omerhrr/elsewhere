<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Pay" verticalAlignment="center" />
      </stack-layout>

      <!-- result -->
      <stack-layout v-if="result" row="1" padding="28" verticalAlignment="center">
        <label :text="result.status === 'completed' ? '✓' : '●'" fontSize="44" textAlignment="center"
               :class="result.status === 'completed' ? 'pos' : 'warn'" marginBottom="14" />
        <label class="h3" textAlignment="center" :text="result.status === 'completed' ? 'Paid' : 'Processing payment'" />
        <label class="tnum gold" fontSize="24" fontWeight="700" textAlignment="center" :text="fmt(result.amount, result.currency)" />
        <label class="caption" textAlignment="center" :text="result.counterparty" marginBottom="10" />
        <label v-if="result.fx" class="caption" fontSize="11" textAlignment="center" textWrap="true"
               :text="`Funded from ${result.fx.from_currency} @ ${result.fx.rate.toFixed(4)} · 0.8% card FX`" />
        <ew-button label="Done" variant="ghost" marginTop="24" @tap="$navigateBack" />
      </stack-layout>

      <scroll-view v-else row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="20">
          <grid-layout columns="*,8,*" marginBottom="14">
            <button :col="0" text="Scan QR" :class="['btn-chip', tab === 'qr' ? 'chip-on' : '']" @tap="tab = 'qr'" />
            <button :col="2" text="Payment links" :class="['btn-chip', tab === 'links' ? 'chip-on' : '']" @tap="tab = 'links'" />
          </grid-layout>

          <template v-if="tab === 'qr' && !selectedMerchant">
            <label class="overline" text="NEARBY MERCHANTS" marginBottom="8" />
            <stack-layout v-for="m in merchants" :key="m.index" class="card border-soft" marginBottom="8" @tap="pickMerchant(m)">
              <grid-layout columns="auto, *, auto">
                <label col="0" text="▣" fontSize="15" class="gold" marginRight="12" verticalAlignment="center" />
                <stack-layout col="1">
                  <label class="body" fontSize="13.5" :text="m.name" />
                  <label class="caption" fontSize="11" :text="`QR ready · ${m.currency}`" />
                </stack-layout>
                <label col="2" class="tnum gold-2" fontSize="12.5" fontWeight="700" verticalAlignment="center"
                       :text="fmt(m.preset_amount, m.currency)" />
              </grid-layout>
            </stack-layout>
          </template>

          <template v-else-if="tab === 'links' && !selectedLink">
            <label class="overline" text="ELSEWHERE-COMPATIBLE LINKS" marginBottom="8" />
            <stack-layout v-for="l in links" :key="l.index" class="card border-soft" marginBottom="8" @tap="pickLink(l)">
              <grid-layout columns="auto, *, auto">
                <label col="0" text="🔗" fontSize="14" marginRight="12" verticalAlignment="center" />
                <stack-layout col="1">
                  <label class="body" fontSize="13.5" :text="l.name" />
                  <label class="caption" fontSize="11" text="elsewhere.link/p/…" />
                </stack-layout>
                <label col="2" class="tnum gold-2" fontSize="12.5" fontWeight="700" verticalAlignment="center"
                       :text="fmt(l.amount, l.currency)" />
              </grid-layout>
            </stack-layout>
          </template>

          <template v-else>
            <stack-layout class="card">
              <grid-layout columns="*, auto" marginBottom="10">
                <stack-layout col="0">
                  <label class="body" fontWeight="700" fontSize="14" :text="selectedMerchant?.name ?? selectedLink?.name ?? ''" />
                  <label class="caption" fontSize="11" :text="selectedMerchant ? 'Merchant · QR' : 'Payment link'" />
                </stack-layout>
                <label col="1" text="Cancel" class="muted" fontSize="12" verticalAlignment="center" @tap="clearSelection" />
              </grid-layout>

              <template v-if="selectedMerchant">
                <label class="overline" :text="`AMOUNT (${merchantCcy})`" marginBottom="4" />
                <label class="tnum" fontSize="30" fontWeight="700" color="#f4efe6" :text="`${symbol}${amountStr || '0.00'}`" marginBottom="8" />
              </template>

              <label class="overline" text="FUNDING SOURCE (§35)" marginBottom="6" />
              <grid-layout columns="*,8,*,8,*">
                <button v-for="a in activeAccounts" :key="a.id" :col="idx(a.currency) * 2"
                        :text="`${a.currency}`" :class="['btn-chip', funding === a.currency ? 'chip-on' : '']" @tap="funding = a.currency" />
              </grid-layout>
              <label v-if="funding !== merchantCcy && amount > 0" class="caption" fontSize="10.5" textWrap="true" marginTop="8"
                     :text="`Converts from your ${funding} balance · 0.8% card FX`" />
            </stack-layout>
          </template>
        </stack-layout>
      </scroll-view>

      <stack-layout v-if="selectedMerchant || selectedLink" row="2" class="section" paddingBottom="20">
        <ew-button :label="`Confirm payment of ${fmt(amount, merchantCcy)}`" :busy="busy" @tap="pay" />
      </stack-layout>
      <stack-layout v-else row="2" />
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, Txn } from '../services/api'
import { useData } from '../store'
import { fmt, CURRENCIES } from '../services/money'
import EwButton from '../components/EwButton.vue'

type Merchant = { index: number; name: string; currency: string; preset_amount: number }
type Link = { index: number; name: string; currency: string; amount: number }

export default defineComponent({
  components: { EwButton },
  data: () => ({
    tab: 'qr',
    merchants: [] as Merchant[],
    links: [] as Link[],
    selectedMerchant: null as Merchant | null,
    selectedLink: null as Link | null,
    amountStr: '',
    funding: 'USD',
    result: null as Txn | null,
    busy: false,
  }),
  computed: {
    data() {
      return useData()
    },
    activeAccounts() {
      return this.data.accounts.filter((a) => a.status === 'active')
    },
    merchantCcy(): string {
      return this.selectedMerchant?.currency ?? this.selectedLink?.currency ?? 'NGN'
    },
    amount(): number {
      if (this.selectedMerchant) return Math.round(parseFloat(this.amountStr || '0') * 100)
      return this.selectedLink?.amount ?? 0
    },
    symbol(): string {
      return CURRENCIES[this.merchantCcy]?.symbol ?? ''
    },
  },
  mounted() {
    api.qrMerchants().then((r) => (this.merchants = r.merchants)).catch(() => {})
    api.links().then((r) => (this.links = r.links)).catch(() => {})
  },
  methods: {
    fmt,
    idx(c: string): number {
      const list = ['USD', 'EUR', 'NGN']
      return Math.max(0, list.indexOf(c))
    },
    symbol2: (c: string) => CURRENCIES[c]?.symbol ?? '',
    pickMerchant(m: Merchant) {
      this.selectedMerchant = m
      this.selectedLink = null
      this.amountStr = (m.preset_amount / 100).toString()
      this.funding = m.currency === 'NGN' ? 'NGN' : m.currency
    },
    pickLink(l: Link) {
      this.selectedLink = l
      this.selectedMerchant = null
      this.funding = l.currency
    },
    clearSelection() {
      this.selectedMerchant = null
      this.selectedLink = null
    },
    async pay() {
      this.busy = true
      try {
        this.result = this.selectedMerchant
          ? await api.qrPay({ merchant_index: this.selectedMerchant.index, amount: this.amount, funding_currency: this.funding })
          : await api.linkPay({ link_index: this.selectedLink!.index, funding_currency: this.funding })
        this.data.refresh()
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
