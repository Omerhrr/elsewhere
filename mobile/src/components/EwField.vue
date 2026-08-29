<template>
  <stack-layout class="field-wrap">
    <label class="field-label" :text="label.toUpperCase()" />
    <textfield :class="['input']" v-model="model" :hint="hint" :secure="secure"
               :keyboardType="numeric ? 'number' : 'text'" @focus="$emit('focus')" />
  </stack-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
export default defineComponent({
  props: {
    label: { type: String, required: true },
    hint: { type: String, default: '' },
    secure: { type: Boolean, default: false },
    numeric: { type: Boolean, default: false },
    modelValue: { type: String, default: '' },
  },
  emits: ['update:modelValue', 'focus'],
  computed: {
    model: {
      get(): string {
        return this.modelValue
      },
      set(v: string) {
        this.$emit('update:modelValue', v)
      },
    },
  },
})
</script>

<style scoped>
.field-wrap {
  margin-bottom: 12;
}
</style>
