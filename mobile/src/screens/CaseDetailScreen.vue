<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="`Case #${caseId.slice(-6).toUpperCase()}`" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <template v-if="kase">
            <label class="h3" :text="kase.subject" textWrap="true" marginBottom="8" />
            <label class="pill pill-processing" :text="`●  ${kase.status}`" />

            <stack-layout class="card" marginTop="14">
              <label class="overline" text="UPDATES" marginBottom="8" />
              <stack-layout v-for="(u, i) in kase.updates" :key="i" marginBottom="10">
                <label class="caption gold-2" :text="u.by" />
                <label class="body" fontSize="12.5" :text="u.text" textWrap="true" />
              </stack-layout>
              <label class="caption" fontSize="10.5" textWrap="true"
                     text="This case updates automatically as the investigation progresses. We never promise a resolution time we can't support." />
            </stack-layout>
          </template>
          <label v-else class="caption" text="Loading case…" />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'

export default defineComponent({
  props: { caseId: { type: String, required: true } },
  computed: {
    data() {
      return useData()
    },
    kase() {
      return this.data.cases.find((c) => c.id === this.caseId)
    },
  },
})
</script>
