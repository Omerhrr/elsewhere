<template>
  <Page actionBarHidden="true" class="page">
    <stack-layout padding="28" paddingTop="60">
      <label class="h2" text="Where do you live?" marginBottom="4" />
      <label class="caption" fontSize="12" textWrap="true" text="Your country shapes currencies, funding methods and limits." marginBottom="20" />

      <stack-layout v-for="c in countries" :key="c.code"
                    :class="['card', 'border-soft', chosen === c.code ? 'border-gold' : '']"
                    marginBottom="10" orientation="horizontal" @tap="chosen = c.code">
        <label :text="`${c.flag}  ${c.name}`" class="body flex-grow" />
        <label v-if="chosen === c.code" class="pos" text="✓" fontSize="14" verticalAlignment="center" />
      </stack-layout>

      <ew-button label="Enter Elsewhere" marginTop="10" @tap="enter" />
    </stack-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useAuth, useData } from '../store'
import EwButton from '../components/EwButton.vue'
import Home from './HomeScreen.vue'

export default defineComponent({
  components: { EwButton },
  data: () => ({
    chosen: 'NG',
    countries: [
      { code: 'NG', flag: '🇳🇬', name: 'Nigeria' },
      { code: 'US', flag: '🇺🇸', name: 'United States' },
      { code: 'GB', flag: '🇬🇧', name: 'United Kingdom' },
      { code: 'DE', flag: '🇩🇪', name: 'Germany' },
    ],
  }),
  methods: {
    enter() {
      useAuth().completeOnboarding()
      useData().refresh()
      this.$navigateTo(Home, { clearHistory: true, frame: 'main-frame' })
    },
  },
})
</script>
