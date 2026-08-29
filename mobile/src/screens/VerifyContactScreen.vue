<template>
  <Page actionBarHidden="true" class="page">
    <stack-layout padding="28" paddingTop="60">
      <label class="h2" text="Verify your contact" marginBottom="4" />
      <label class="caption" fontSize="12" textWrap="true" text="We sent a 5-digit code. Any code works in this prototype." marginBottom="20" />

      <grid-layout columns="*,12,*,12,*,12,*,12,*" marginBottom="20">
        <label v-for="i in 5" :key="i" :col="(i - 1) * 2" class="h2 tnum border-soft midnight-2"
               :text="code[i - 1] ?? '·'" textAlignment="center" borderRadius="12" padding="12" />
      </grid-layout>

      <ew-field label="Code" v-model="code" hint="41829" numeric="true" marginBottom="12" />
      <ew-button label="Autofill demo code" variant="ghost" @tap="code = '41829'" marginBottom="10" />
      <ew-button label="Verify" :isEnabled="code.length >= 5" @tap="next" />
    </stack-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'
import SecuritySetup from './SecuritySetupScreen.vue'

export default defineComponent({
  components: { EwButton, EwField },
  data: () => ({ code: '' }),
  methods: {
    next() {
      this.$navigateTo(SecuritySetup, { clearHistory: true, frame: 'main-frame' })
    },
  },
})
</script>
