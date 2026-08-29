<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" @tap="done ? $navigateBack() : $navigateBack()" verticalAlignment="center" />
        <label class="title" text="Convert" verticalAlignment="center" />
      </stack-layout>

      <!-- result state -->
      <stack-layout v-if="result" row="1" padding="28" verticalAlignment="center">
        <label :text="result.status === 'completed' ? '⇄' : '●'" fontSize="44" textAlignment="center" :class="result.status === 'completed' ? 'pos' : 'warn'" marginBottom="14" />
        <label class="h3" textAlignment="center" :text="result.status === 'completed' ? 'Converted' : 'Converting…'" marginBottom="10" />
        <label class="tnum body" fontSize="15" textAlignment="center" :text="`${fmt(result.fx?.source_amount ?? 0, src)} → ${fmt(result.amount, dst)}`" marginBottom="10" />
        <ew-status :status="result.status" />
        <ew-button label="Done" variant="ghost" marginTop="24" @tap="$navigateBack" />
      </stack-layout>

      <!-- quote state -->
      <scroll-view v-else row="1">
        <stack-layout class="section" paddingTop="16">
          <label class="overline" text="FROM" marginBottom="6" />
          <grid-layout columns="*,8,*,8,*" marginBottom="14">
            <button v-for="c in fromOptions" :key="c" :col="colOf(fromOptions, c)" :text="c"
                    :class="['btn-chip', src === c ? 'chip-on' : '']" @tap="src = c" />
          </grid-layout>

          <label class="tnum" fontSize="38" fontWeight="700" color="#f4efe6" textAlignment="center" :text="`${symbolOf(src)}${amountStr || '0.00'}`" />
          <label class="caption" textAlignment="center" :text="`Available: ${fmt(srcAvail, src)}`" marginBottom="10" />

          <label class="overline" text="TO" marginBottom="6" />
          <grid-layout columns="*,8,*,8,*" marginBottom="14">
            <button v-for="c in toOptions" :key="c" :col="colOf(toOptions, c)" :text="c"
                    :class="['btn-chip', dst === c ? 'chip-on' : '']" @tap="dst = c" />
          </grid-layout>

          <stack-layout v-if="quote" class="card" marginTop="4">
            <grid-layout columns="*, auto" marginBottom="8">
              <label col="0" class="caption" text="You receive" />
              <label col="1" class="tnum pos" fontSize="17" fontWeight="700" :text="fmt(quote.dest_amount, dst)" />
            </grid-layout>
            <stack-layout class="divider" marginBottom="8" />
            <grid-layout columns="*, auto" marginBottom="8">
              <label col="0" class="caption" text="Guaranteed for" />
              <label col="1" class="tnum warn" fontSize="13" fontWeight="700" :text="`${secLeft}s`" />
            </grid-layout>
            <stack-layout class="divider" marginBottom="8" />
            <grid-layout columns="*, auto" marginBottom="8">
              <label col="0" class="caption" text="Rate (incl. 0.45% FX)" />
              <label col="1" class="tnum body" fontSize="13" :text="`1 ${src} = ${quote.rate.toFixed(4)} ${dst}`" />
            </grid-layout>
            <stack-layout class="divider" marginBottom="8" />
            <grid-layout columns="*, auto">
              <label col="0" class="caption" text="Fee" />
              <label col="1" class="tnum body" fontSize="13" :text="fmt(quote.fee, src)" />
            </grid-layout>
          </stack-layout>
          <label v-if="quoteExpired" class="caption warn" textAlignment="center" marginTop="10"
                 text="This quote has expired. Never executed against an expired rate." />
          <label v-if="err" class="caption neg" :text="err" textWrap="true" marginTop="10" />
        </stack-layout>
      </scroll-view>

      <stack-layout row="2" class="section" paddingBottom="20">
        <ew-button v-if="!quote" label="Get quote" :busy="busy" @tap="makeQuote" />
        <ew-button v-else-if="quoteExpired" label="Get new rate" :busy="busy" @tap="makeQuote" />
        <ew-button v-else :label="`Convert ${fmt(quote!.source_amount, src)}`" :busy="busy" @tap="doConvert" />
      </stack-layout>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, Quote } from '../services/api'
import { useData } from '../store'
import { fmt, CURRENCIES } from '../services/money'
import EwButton from '../components/EwButton.vue'
import EwStatus from '../components/EwStatus.vue'
import EwField from '../components/EwField.vue'

export default defineComponent({
  components: { EwButton, EwStatus, EwField },
  data: () => ({
    src: 'USD',
    dst: 'EUR',
    amountStr: '',
    quote: null as Quote | null,
    result: null as import('../services/api').Txn | null,
    secLeft: 60,
    busy: false,
    err: '',
    ticker: 0 as unknown as ReturnType<typeof setInterval>,
  }),
  computed: {
    data() {
      return useData()
    },
    fromOptions(): string[] {
      return ['USD', 'EUR', 'NGN']
    },
    toOptions(): string[] {
      return this.fromOptions.filter((c) => c !== this.src)
    },
    srcAvail(): number {
      return this.data.accounts.find((a) => a.currency === this.src)?.available ?? 0
    },
    quoteExpired(): boolean {
      return !!this.quote && Date.now() >= this.quote.expires_at
    },
  },
  watch: {
    src() { this.quote = null },
    dst() { this.quote = null },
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
    symbolOf(c: string): string {
      return CURRENCIES[c]?.symbol ?? ''
    },
    colOf(list: string[], c: string): number {
      return list.indexOf(c) * 2
    },
    async makeQuote() {
      const amount = Math.round(parseFloat(this.amountStr || '0') * 100)
      if (amount <= 0) return
      this.busy = true
      this.err = ''
      try {
        this.quote = await api.convertPlan({ src: this.src, dst: this.dst, amount })
      } catch (e) {
        this.err = e instanceof Error ? e.message : 'Could not get a quote.'
      } finally {
        this.busy = false
      }
    },
    async doConvert() {
      if (!this.quote) return
      if (Date.now() >= this.quote.expires_at) {
        this.err = 'Quote expired — never executed against an expired rate.'
        this.quote = null
        return
      }
      this.busy = true
      try {
        this.result = await api.convert(this.quote.id)
        this.data.refresh()
      } catch (e) {
        this.err = e instanceof Error ? e.message : 'Conversion failed.'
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
