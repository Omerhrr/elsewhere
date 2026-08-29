<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="mode === 'add' ? 'Add money' : 'Withdraw'" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="20">
          <label class="overline" :text="mode === 'add' ? 'CURRENCY' : 'FROM'" marginBottom="6" />
          <grid-layout columns="*,8,*,8,*" marginBottom="14">
            <button v-for="c in ccys" :key="c" :col="idx(c) * 2" :text="c"
                    :class="['btn-chip', ccy === c ? 'chip-on' : '']" @tap="ccy = c" />
          </grid-layout>

          <label class="tnum" fontSize="38" fontWeight="700" color="#f4efe6" textAlignment="center"
                 :text="`${symbol}${amountStr || '0.00'}`" />
          <label class="caption" textAlignment="center" :text="`Available: ${fmt(avail, ccy)}`" marginBottom="16" />

          <!-- §12: methods only where available, each with fee + settlement expectation -->
          <template v-if="mode === 'add'">
            <label class="overline" text="CHOOSE METHOD" marginBottom="8" />
            <stack-layout v-for="m in methods" :key="m.id" :class="['card', 'border-soft', method === m.id ? 'border-gold' : '']"
                          marginBottom="8" orientation="horizontal" @tap="method = m.id">
              <stack-layout class="flex-grow">
                <label class="body" fontSize="13.5" :text="m.label" />
                <label class="caption" fontSize="11" :text="m.eta" textWrap="false" />
              </stack-layout>
              <label :text="m.fee" fontSize="11" :class="m.fee.startsWith('No') ? 'pos' : 'warn'" verticalAlignment="center" />
            </stack-layout>
          </template>

          <stack-layout v-else class="card">
            <review-row label="Destination" value="Linked bank account •••• 7041" />
            <review-row label="Withdrawal fee" :value="fmt(fee, ccy)" />
            <review-row label="You receive" :value="fmt(amount, ccy)" bold="true" accent="true" />
          </stack-layout>

          <label v-if="err" class="caption neg" :text="err" textWrap="true" marginTop="10" />
        </stack-layout>
      </scroll-view>

      <stack-layout row="2" class="section" paddingBottom="20">
        <ew-button v-if="mode === 'add'" :label="cta" :busy="busy" @tap="doAdd" />
        <ew-button v-else :label="`Review withdrawal of ${fmt(amount, ccy)}`" :busy="busy" @tap="doWithdraw" />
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
import ReviewRow from './ReviewRow.vue'
import TransactionDetailScreen from './TransactionDetailScreen.vue'

export default defineComponent({
  components: { EwButton, ReviewRow },
  props: {
    mode: { type: String, default: 'add' }, // add | withdraw
  },
  data: () => ({
    ccy: 'USD',
    ccys: ['USD', 'EUR', 'NGN'],
    amountStr: '',
    method: 'bank',
    busy: false,
    err: '',
    methods: [
      { id: 'bank', label: 'Bank transfer', fee: 'No fee', eta: 'Arrives in ~15s (simulated)' },
      { id: 'card', label: 'Debit card', fee: '1.5% card fee', eta: 'Instant (simulated)' },
      { id: 'local', label: 'Local payment method', fee: 'No fee', eta: 'Fast (simulated)' },
    ],
  }),
  computed: {
    data() {
      return useData()
    },
    symbol(): string {
      return CURRENCIES[this.ccy]?.symbol ?? ''
    },
    avail(): number {
      return this.data.accounts.find((a) => a.currency === this.ccy && a.status === 'active')?.available ?? 0
    },
    amount(): number {
      return Math.round(parseFloat(this.amountStr || '0') * 100)
    },
    fee(): number {
      return ({ USD: 150, EUR: 140, NGN: 1000 } as Record<string, number>)[this.ccy] ?? 150
    },
    cta(): string {
      if (!this.method) return 'Choose a method'
      const m = this.methods.find((x) => x.id === this.method)?.label ?? ''
      return `Add ${fmt(this.amount, this.ccy)} via ${m}`
    },
  },
  methods: {
    fmt,
    idx(c: string): number {
      return this.ccys.indexOf(c)
    },
    async doAdd() {
      if (this.amount <= 0) return
      this.busy = true
      this.err = ''
      try {
        const t = await api.deposit({ currency: this.ccy, amount: this.amount, method: this.method })
        this.data.refresh()
        this.$navigateTo(TransactionDetailScreen, { frame: 'main-frame', props: { txnId: t.id } })
      } catch (e) {
        this.err = e instanceof Error ? e.message : 'Deposit failed.'
      } finally {
        this.busy = false
      }
    },
    async doWithdraw() {
      if (this.amount <= 0) return
      this.busy = true
      this.err = ''
      try {
        const t = await api.withdraw({ currency: this.ccy, amount: this.amount })
        this.data.refresh()
        this.$navigateTo(TransactionDetailScreen, { frame: 'main-frame', props: { txnId: t.id } })
      } catch (e) {
        this.err = e instanceof Error ? e.message : 'Withdrawal failed.'
      } finally {
        this.busy = false
      }
    },
  },
})
</script>

<style scoped>
.btn-chip {
  background-color: #0f2038;
  color: #8f9bb3;
  border-radius: 12;
  border-width: 1;
  border-color: rgba(201, 169, 110, 0.16);
  font-size: 13;
  font-weight: 700;
  height: 42;
}
.chip-on {
  background-color: rgba(201, 169, 110, 0.12);
  color: #e3c88f;
  border-color: #c9a96e;
}
</style>
