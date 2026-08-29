<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Legal & documents" verticalAlignment="center" />
      </stack-layout>
      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <stack-layout v-for="d in docs" :key="d[0]" class="card border-soft" marginBottom="8">
            <label class="body" fontSize="13.5" :text="d[0]" />
            <label class="caption" fontSize="10.5" :text="d[1]" />
          </stack-layout>
          <label class="caption" fontSize="10.5" textWrap="true"
                 text="Elsewhere is a product prototype — these documents are illustrative placeholders, not legal text." />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
export default defineComponent({
  data: () => ({
    docs: [
      ['Terms of service', 'Elsewhere Financial Technologies B.V.'],
      ['Privacy notice', 'How we handle your data'],
      ['Fees & rates disclosure', 'All fees, before you pay them'],
      ['LP risk disclosure', 'Read before providing liquidity'],
      ['Licenses & registrations', 'Jurisdiction-specific'],
    ] as string[][],
  }),
})
</script>
