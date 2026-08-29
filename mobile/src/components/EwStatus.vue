<template>
  <label class="pill" :class="pillClass" :text="`${glyph}  ${label}`" />
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'

const META: Record<string, { glyph: string; label: string; cls: string }> = {
  completed: { glyph: '✓', label: 'Completed', cls: 'pill-completed' },
  processing: { glyph: '●', label: 'Processing', cls: 'pill-processing' },
  pending: { glyph: '●', label: 'Pending', cls: 'pill-processing' },
  held: { glyph: '◌', label: 'Held', cls: 'pill-unknown' },
  unknown: { glyph: '?', label: 'Being confirmed', cls: 'pill-unknown' },
  failed: { glyph: '!', label: 'Failed', cls: 'pill-failed' },
}

export default defineComponent({
  props: { status: { type: String, required: true } },
  computed: {
    meta(): { glyph: string; label: string; cls: string } {
      return META[this.status] ?? META.processing
    },
    glyph(): string {
      return this.meta.glyph
    },
    label(): string {
      return this.meta.label
    },
    pillClass(): string {
      return this.meta.cls
    },
  },
})
</script>
