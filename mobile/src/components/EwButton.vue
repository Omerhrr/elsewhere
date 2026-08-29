<template>
  <button :class="[variant === 'gold' ? 'btn-gold' : variant === 'danger' ? 'btn-danger' : 'btn-ghost']"
          :isEnabled="!busy" @tap="$emit('tap')">
    <formatted-string v-if="busy"><span style="color:#0a1628">…</span></formatted-string>
    <formatted-string v-else><span :text="label" /></formatted-string>
  </button>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
export default defineComponent({
  props: {
    label: { type: String, required: true },
    variant: { type: String, default: 'gold' }, // gold | ghost | danger
    busy: { type: Boolean, default: false },
  },
  emits: ['tap'],
})
</script>
