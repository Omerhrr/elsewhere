<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Choose a pool" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <stack-layout v-for="p in data.pools" :key="p.id" :class="['card', p.status !== 'open' ? 'border-soft' : '']"
                        marginBottom="10" opacity="100" @tap="p.status === 'open' && openDeposit(p.id)">
            <grid-layout columns="*, auto" marginBottom="10">
              <stack-layout col="0">
                <label class="body" fontWeight="700" :text="p.name" />
                <label class="caption" fontSize="11" :text="`TVL ${fmt(p.tvl, p.currency)}`" />
              </stack-layout>
              <label col="1" :text="p.status === 'open' ? 'Open' : p.status === 'at_capacity' ? 'At capacity' : 'Unavailable'"
                     fontSize="10.5" fontWeight="600"
                     :class="p.status === 'open' ? 'pos' : 'muted'" verticalAlignment="center" />
            </grid-layout>
            <stack-layout :style="{ backgroundColor: '#16294a', height: '5', borderRadius: '3' }">
              <stack-layout :style="{ backgroundColor: p.utilization > 0.9 ? '#e05c5c' : p.utilization > 0.7 ? '#d9a441' : '#3ecf8e', height: '5', borderRadius: '3', width: `${p.utilization * 100}%` }" />
            </stack-layout>
            <grid-layout columns="*, auto" marginTop="6">
              <label col="0" class="caption" fontSize="10" text="Utilization" />
              <label col="1" class="tnum caption" fontSize="10" :text="`${Math.round(p.utilization * 100)}%`" />
            </grid-layout>
            <stack-layout :style="{ backgroundColor: '#0b1830', borderRadius: '8', padding: '8 12' }" marginTop="8" orientation="horizontal">
              <label class="caption flex-grow" fontSize="10.5" text="Indicative yield (historical)" verticalAlignment="center" />
              <label class="tnum gold-2" fontSize="12" fontWeight="700" :text="`${(p.indicative_yield * 100).toFixed(1)}% — not guaranteed`" verticalAlignment="center" />
            </stack-layout>
          </stack-layout>
          <label class="caption" fontSize="10.5" textWrap="true"
                 text="Only pools eligible for you are shown. A full pool can still serve customers — it just can't accept new LP capital right now." />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import { fmt } from '../services/money'
import LPDepositScreen from './LPDepositScreen.vue'

export default defineComponent({
  computed: {
    data() {
      return useData()
    },
  },
  methods: {
    fmt,
    openDeposit(poolId: string) {
      this.$navigateTo(LPDepositScreen, { frame: 'main-frame', props: { poolId } })
    },
  },
})
</script>
