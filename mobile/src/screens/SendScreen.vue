<template>
  <Page actionBarHidden="true" class="page">
    <action-bar-hidden />
    <grid-layout rows="auto, *, auto">
      <!-- header -->
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="goBack" />
        <label class="title" :text="stepTitle" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="20">
          <!-- STEP 1: recipient §9.2 -->
          <template v-if="step === 'recipient'">
            <label class="body" text="Who are you sending to?" marginBottom="12" />
            <ew-field label="" v-model="query" hint="Search name, phone, email…" marginBottom="12" />
            <stack-layout v-for="r in filtered" :key="r.id" class="card border-soft" marginBottom="8" orientation="horizontal" padding="14" @tap="pick(r)">
              <label :text="initials(r.name)" fontSize="13" fontWeight="700" class="midnight-3 gold-2" borderRadius="999" width="36" height="36" textAlignment="center" marginRight="12" verticalAlignment="center" />
              <stack-layout class="flex-grow">
                <label class="body" fontSize="13.5" :text="r.name + (r.verified ? ' ✓' : '')" />
                <label class="caption" fontSize="11" :text="r.detail" textWrap="false" />
              </stack-layout>
            </stack-layout>
          </template>

          <!-- STEP 2: amount + quote §9.3 -->
          <template v-else-if="step === 'amount'">
            <stack-layout class="card border-soft" orientation="horizontal" marginBottom="20" padding="12">
              <label :text="initials(recipient?.name ?? '')" fontSize="13" fontWeight="700" class="midnight-3 gold-2" borderRadius="999" width="36" height="36" textAlignment="center" marginRight="12" verticalAlignment="center" />
              <stack-layout>
                <label class="body" fontSize="13.5" :text="recipient?.name ?? ''" />
                <label class="caption" fontSize="11" :text="recipient?.detail ?? ''" textWrap="false" />
              </stack-layout>
            </stack-layout>

            <label class="overline" textAlignment="center" text="YOU SEND" />
            <label class="tnum" fontSize="40" fontWeight="700" color="#f4efe6" textAlignment="center" :text="`$${amountStr || '0.00'}`" />
            <label class="caption" textAlignment="center" :text="`Available in USD: ${fmt(usdAvail, 'USD')}`" marginBottom="18" />

            <stack-layout v-if="quote" class="card">
              <grid-layout columns="*, auto" marginBottom="8">
                <label col="0" class="caption" text="Recipient gets" />
                <label col="1" class="tnum pos" fontSize="17" fontWeight="700" :text="fmt(quote.dest_amount, quote.dst)" />
              </grid-layout>
              <stack-layout class="divider" marginBottom="8" />
              <grid-layout columns="*, auto" marginBottom="8">
                <label col="0" class="caption" text="Rate (incl. 0.45% FX)" />
                <label col="1" class="tnum body" fontSize="13" :text="`1 USD = ${quote.rate.toFixed(4)} ${quote.dst}`" />
              </grid-layout>
              <stack-layout class="divider" marginBottom="8" />
              <grid-layout columns="*, auto">
                <label col="0" class="caption" text="Quote expires in" />
                <label col="1" class="tnum warn" fontSize="13" fontWeight="700" :text="`${secLeft}s`" />
              </grid-layout>
            </stack-layout>
            <label v-if="err" class="caption neg" :text="err" textWrap="true" marginTop="10" />
          </template>

          <!-- STEP 3: review §9.4 -->
          <template v-else-if="step === 'review' && quote">
            <stack-layout class="card">
              <review-row label="You send" :value="fmt(quote.source_amount, 'USD')" />
              <review-row label="Recipient" :value="recipient?.name ?? ''" />
              <review-row label="Destination" :value="recipient?.detail ?? ''" />
              <review-row label="Exchange rate" :value="`1 USD = ${quote.rate.toFixed(4)} ${quote.dst}`" />
              <review-row label="Fee" :value="fmt(quote.fee, 'USD')" />
              <stack-layout class="divider" margin="8 0" />
              <review-row label="Recipient receives" :value="fmt(quote.dest_amount, quote.dst)" bold="true" accent="true" />
            </stack-layout>
            <label class="caption" fontSize="11" textWrap="true" marginTop="10"
                   text="Fees are shown before you confirm — no hidden charges. If the partner can't complete the transfer, your available balance is restored automatically." />
            <label v-if="err" class="caption neg" :text="err" textWrap="true" marginTop="10" />
          </template>
        </stack-layout>
      </scroll-view>

      <!-- footer action -->
      <stack-layout row="2" class="section" paddingBottom="20">
        <template v-if="step === 'amount'">
          <ew-button v-if="!quote" label="Get quote" :busy="busy" @tap="makePlan" />
          <ew-button v-else-if="expired" label="Quote expired — get new rate" :busy="busy" @tap="makePlan" />
          <ew-button v-else label="Review transfer" @tap="step = 'review'" />
        </template>
        <template v-else-if="step === 'review' && quote">
          <ew-button label="Confirm transfer" :busy="busy" @tap="confirmSend" />
        </template>
      </stack-layout>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, ApiError, Quote, Recipient } from '../services/api'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'
import ReviewRow from './ReviewRow.vue'
import SendResultScreen from './SendResultScreen.vue'

export default defineComponent({
  components: { EwButton, EwField, ReviewRow },
  data: () => ({
    step: 'recipient',
    query: '',
    recipient: null as Recipient | null,
    amountStr: '',
    quote: null as Quote | null,
    secLeft: 60,
    busy: false,
    err: '',
    idem: '',
    ticker: 0 as unknown as ReturnType<typeof setInterval>,
  }),
  computed: {
    data() {
      return useData()
    },
    filtered(): Recipient[] {
      const q = this.query.toLowerCase()
      return this.data.recipients.filter((r) => r.name.toLowerCase().includes(q))
    },
    usdAvail(): number {
      return this.data.accounts.find((a) => a.currency === 'USD')?.available ?? 0
    },
    expired(): boolean {
      return !!this.quote && Date.now() >= this.quote.expires_at
    },
    stepTitle(): string {
      return this.step === 'recipient' ? 'Send money' : this.step === 'amount' ? 'Send' : 'Review transfer'
    },
  },
  mounted() {
    this.ticker = setInterval(() => {
      if (this.quote) this.secLeft = Math.max(0, Math.ceil((this.quote.expires_at - Date.now()) / 1000))
    }, 300)
  },
  beforeUnmount() {
    clearInterval(this.ticker)
  },
  methods: {
    fmt,
    initials(name: string): string {
      return name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
    },
    pick(r: Recipient) {
      this.recipient = r
      this.quote = null
      this.amountStr = ''
      this.step = 'amount'
    },
    async makePlan() {
      if (!this.recipient) return
      const amount = Math.round(parseFloat(this.amountStr || '0') * 100)
      if (amount <= 0) return
      this.busy = true
      this.err = ''
      try {
        this.quote = await api.sendPlan({ recipient_id: this.recipient.id, src: 'USD', dst: this.recipient.currency, amount })
      } catch (e) {
        this.err = e instanceof ApiError ? e.message : 'Could not create a quote.'
      } finally {
        this.busy = false
      }
    },
    async confirmSend() {
      if (!this.quote || !this.recipient) return
      if (Date.now() >= this.quote.expires_at) {
        this.err = 'This quote has expired. Get a new rate to continue.'
        this.quote = null
        return
      }
      this.busy = true
      this.err = ''
      try {
        if (!this.idem) this.idem = `send-${this.quote.id}-${Date.now()}`
        const t = await api.send({ quote_id: this.quote.id, recipient_id: this.recipient.id }, this.idem)
        this.data.refresh()
        this.$navigateTo(SendResultScreen, {
          frame: 'main-frame',
          props: { txnId: t.id, name: this.recipient.name, detail: this.recipient.detail },
        })
      } catch (e) {
        this.err = e instanceof ApiError ? e.message : 'The transfer could not be created.'
      } finally {
        this.busy = false
      }
    },
    goBack() {
      if (this.step === 'recipient') this.$navigateBack()
      else if (this.step === 'amount') this.step = 'recipient'
      else this.step = 'amount'
    },
  },
})
</script>
