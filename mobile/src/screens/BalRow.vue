<template>
  <grid-layout columns="*, auto" padding="12 0">
    <stack-layout col="0">
      <label class="body" fontSize="13" :text="label" />
      <label class="caption" fontSize="10.5" :text="hint" textWrap="false" />
    </stack-layout>
    <label col="1" class="tnum" fontSize="14" fontWeight="700" verticalAlignment="center"
           :class="warn ? 'warn' : 'ivory'" :text="value" textAlignment="right" />
  </grid-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
export default defineComponent({
  props: {
    label: { type: String, required: true },
    hint: { type: String, default: '' },
    value: { type: String, required: true },
    warn: { type: [Boolean, String], default: false },
    bold: { type: [Boolean, String], default: false },
  },
})
</script>
