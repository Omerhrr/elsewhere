<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Limits" verticalAlignment="center" />
      </stack-layout>
      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <label class="caption" fontSize="11" marginBottom="12" textWrap="true"
                 text="Verify your identity to raise your limits. Usage updates the moment money moves (§45)." />
          <stack-layout v-for="l in limits" :key="l.id" class="card" marginBottom="10">
            <stack-layout orientation="horizontal">
              <label class="body" fontWeight="700" :text="l.label" flex-grow="1" />
              <label class="tnum caption" :text="`${fmt(l.used, l.currency)} / ${fmt(l.cap, l.currency)}`" />
            </stack-layout>
            <grid-layout rows="6" marginTop="8" marginBottom="4" class="limit-track">
              <stack-layout row="0" orientation="horizontal" class="limit-fill" :width="pct(l) + '%'" />
            </grid-layout>
            <label class="caption" fontSize="9.5" :text="l.resets" />
          </stack-layout>
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { fmt } from '../services/money'
import { Limit } from '../services/api'
import { useData } from '../store'

export default defineComponent({
  computed: {
    data() {
      return useData()
    },
    limits(): Limit[] {
      return this.data.me?.limits ?? []
    },
  },
  methods: {
    fmt,
    pct(l: Limit): number {
      if (l.cap <= 0) return 0
      return Math.min(100, Math.round((l.used / l.cap) * 100))
    },
  },
})
</script>

<style scoped>
.limit-track {
  background-color: rgba(201, 169, 110, 0.12);
  border-radius: 3;
}
.limit-fill {
  background-color: #c9a96e;
  border-radius: 3;
}
</style>
