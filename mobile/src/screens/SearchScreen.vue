<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Search" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <ew-field label="" v-model="q" hint="Transactions, recipients, currencies…" marginBottom="14" />

          <template v-if="q.length > 0">
            <label class="overline" text="RECIPIENTS" marginBottom="8" />
            <stack-layout v-for="r in recipientHits" :key="r.id" class="card border-soft" marginBottom="6" orientation="horizontal" padding="12">
              <label :text="r.name" class="body flex-grow" fontSize="13.5" />
              <label text="Send" class="gold-2" fontSize="12" fontWeight="600" verticalAlignment="center" />
            </stack-layout>
            <label v-if="recipientHits.length === 0" class="caption" text="No recipient matches." marginBottom="10" />

            <label class="overline" text="TRANSACTIONS" marginBottom="8" marginTop="6" />
            <stack-layout v-for="t in txnHits" :key="t.id" class="card border-soft" marginBottom="6" @tap="goTxn(t.id)">
              <grid-layout columns="*, auto">
                <stack-layout col="0">
                  <label class="body" fontSize="13.5" :text="t.counterparty" />
                  <label class="caption" fontSize="10.5" :text="t.reference" />
                </stack-layout>
                <label col="1" class="tnum" fontSize="13" fontWeight="700"
                       :class="t.direction === 'in' ? 'pos' : 'ivory'"
                       :text="fmt(t.amount, t.currency, t.direction === 'in')" />
              </grid-layout>
            </stack-layout>
            <label v-if="txnHits.length === 0" class="caption" :text="`No transactions match “${q}”.`" />
          </template>
          <label v-else class="caption" textAlignment="center" textWrap="true" text="Search everything — transactions, recipients and currencies from one place." />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwField from '../components/EwField.vue'
import TransactionDetailScreen from './TransactionDetailScreen.vue'

export default defineComponent({
  components: { EwField },
  data: () => ({ q: '' }),
  computed: {
    data() {
      return useData()
    },
    ql(): string {
      return this.q.toLowerCase()
    },
    recipientHits() {
      return this.data.recipients.filter((r) => r.name.toLowerCase().includes(this.ql))
    },
    txnHits() {
      return this.data.txns
        .filter((t) => t.counterparty.toLowerCase().includes(this.ql) || t.reference.toLowerCase().includes(this.ql))
        .slice(0, 8)
    },
  },
  methods: {
    fmt,
    goTxn(id: string) {
      this.$navigateTo(TransactionDetailScreen, { frame: 'main-frame', props: { txnId: id } })
    },
  },
})
</script>
