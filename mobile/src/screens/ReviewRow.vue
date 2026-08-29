<template>
  <grid-layout columns="*, auto" marginBottom="9">
    <label col="0" class="caption" :text="label" />
    <label col="1" class="tnum body" fontSize="13.5" :class="accent ? 'pos' : 'ivory'"
           :fontWeight="bold ? '700' : '500'" :text="value" textAlignment="right" />
  </grid-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
export default defineComponent({
  props: {
    label: { type: String, required: true },
    value: { type: String, required: true },
    bold: { type: [Boolean, String], default: false },
    accent: { type: [Boolean, String], default: false },
  },
})
</script>
