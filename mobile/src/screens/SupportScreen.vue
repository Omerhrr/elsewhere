<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Help & support" verticalAlignment="center" />
      </stack-layout>
      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <stack-layout class="card" marginBottom="12">
            <label class="body" fontWeight="700" text="Open a new case" marginBottom="8" />
            <ew-field label="What's wrong?" hint="Describe the problem" v-model="subject" />
            <ew-button label="Open case" variant="gold" @tap="openCase" />
            <label class="caption" fontSize="10" marginTop="6" textWrap="true"
                   text="Attach a transaction from its detail screen and it joins the case automatically." />
          </stack-layout>

          <label class="overline" text="YOUR CASES" marginBottom="8" />
          <stack-layout v-for="c in data.cases" :key="c.id" class="card" marginBottom="10" @tap="openDetail(c.id)">
            <stack-layout orientation="horizontal">
              <label class="body" fontWeight="700" :text="c.subject" flex-grow="1" textWrap="true" />
              <label class="pill" :class="c.status === 'resolved' ? 'pill-done' : 'pill-processing'" :text="c.status" />
            </stack-layout>
            <label class="caption" fontSize="10.5" marginTop="4" :text="latest(c)" textWrap="true" />
          </stack-layout>
          <label v-if="data.cases.length === 0" class="caption" textAlignment="center" marginTop="20"
                 text="No cases yet. When something goes wrong, this is where the investigation lives." />

          <label class="overline" text="DISPUTES" marginTop="6" marginBottom="8" />
          <stack-layout v-for="d in data.disputes" :key="d.id" class="card" marginBottom="10" @tap="openDispute(d.id)">
            <stack-layout orientation="horizontal">
              <label class="body" fontWeight="700" :text="d.category_label" flex-grow="1" textWrap="true" />
              <label class="pill" :class="statusClass(d.status)" :text="statusText(d.status)" />
            </stack-layout>
            <label class="caption" fontSize="10.5" marginTop="4"
                   :text="d.transaction ? `${d.transaction.amount_label} ${d.transaction.currency} · ${d.transaction.counterparty}` : d.txn_id" textWrap="true" />
          </stack-layout>
          <label v-if="data.disputes.length === 0" class="caption" fontSize="10.5" textWrap="true"
                 text="Card and merchant payment disputes opened from a transaction's detail screen appear here with live network progress." />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, Case, Dispute } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'
import CaseDetailScreen from './CaseDetailScreen.vue'
import DisputeDetailScreen from './DisputeDetailScreen.vue'

export default defineComponent({
  components: { EwButton, EwField },
  data() {
    return { subject: '' }
  },
  computed: {
    data() {
      return useData()
    },
  },
  methods: {
    latest(c: Case): string {
      const u = c.updates?.[c.updates.length - 1]
      return u ? u.text : 'Opened'
    },
    statusText(s: string): string {
      return s.replace('resolved_', '✓ ').replace('_', ' ')
    },
    statusClass(s: string): string {
      if (s === 'resolved_refund') return 'pill-done'
      if (s === 'resolved_rejected') return 'pill-neg'
      return 'pill-processing'
    },
    async openCase() {
      const subject = this.subject.trim()
      if (!subject) return
      try {
        await api.openCase({ subject, category: 'general' })
        this.subject = ''
        this.data.refresh()
      } catch { /* ignore */ }
    },
    openDetail(id: string) {
      this.$navigateTo(CaseDetailScreen, { frame: 'main-frame', props: { caseId: id } })
    },
    openDispute(id: string) {
      this.$navigateTo(DisputeDetailScreen, { frame: 'main-frame', props: { disputeId: id } })
    },
  },
})
</script>
