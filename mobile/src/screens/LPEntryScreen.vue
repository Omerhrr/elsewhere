<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Liquidity" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <stack-layout class="card" padding="24" marginBottom="16">
            <label text="◆" fontSize="30" class="gold-2" textAlignment="center" marginBottom="8" />
            <label class="h3" textAlignment="center" text="Become a Liquidity Provider" marginBottom="6" />
            <label class="caption" fontSize="12" textAlignment="center" textWrap="true"
                   text="Your capital joins currency pools that power instant transfers and conversions across Elsewhere. You earn from real corridor usage — indicative yields, never guaranteed ones." />
          </stack-layout>

          <label class="overline" text="WHY IT MATTERS" marginBottom="8" />
          <stack-layout class="card border-soft" marginBottom="8">
            <label class="body" fontWeight="600" text="Liquidity powers every transfer" marginBottom="4" />
            <label class="caption" fontSize="11.5" textWrap="true" text="When someone sends or converts money on Elsewhere, pooled liquidity completes the transaction instantly. Your capital is pooled per currency and used to serve those corridors." />
          </stack-layout>
          <stack-layout class="card border-soft" marginBottom="16">
            <label class="body" fontWeight="600" text="This is different from your balance" marginBottom="4" />
            <label class="caption" fontSize="11.5" textWrap="true" text="LP capital is committed to the pool, carries utilization and withdrawal-availability risk, and can lose value in stress scenarios." />
          </stack-layout>

          <ew-button :label="onboarded ? (positions.length > 0 ? 'View your positions' : 'Choose a pool') : 'Get started — 4 steps'" @tap="next" />

          <template v-if="onboarded && positions.length > 0">
            <label class="overline" text="YOUR POSITIONS" marginBottom="8" marginTop="16" />
            <stack-layout v-for="p in positions" :key="p.id" class="card border-soft" marginBottom="8" @tap="openPosition(p.id)">
              <grid-layout columns="*, auto">
                <stack-layout col="0">
                  <label class="body" fontWeight="600" :text="`${poolName(p.pool_id)} Liquidity`" />
                  <label class="caption" fontSize="11" :text="`Principal ${fmt(p.principal, p.currency)}`" />
                </stack-layout>
                <label col="1" class="tnum pos" fontSize="14" fontWeight="700" verticalAlignment="center"
                       :text="fmt(p.principal + p.earned + p.unrealized, p.currency)" />
              </grid-layout>
            </stack-layout>
          </template>
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import { fmt } from '../services/money'
import EwButton from '../components/EwButton.vue'
import LPOnboardingScreen from './LPOnboardingScreen.vue'
import LPPoolsScreen from './LPPoolsScreen.vue'
import LPPositionScreen from './LPPositionScreen.vue'

export default defineComponent({
  components: { EwButton },
  computed: {
    data() {
      return useData()
    },
    onboarded(): boolean {
      return this.data.me?.profile.lp_onboarded ?? false
    },
    positions() {
      return this.data.lpPositions
    },
  },
  methods: {
    fmt,
    poolName(poolId: string): string {
      return this.data.pools.find((p) => p.id === poolId)?.name ?? 'Pool'
    },
    next() {
      this.$navigateTo(this.onboarded ? LPPoolsScreen : LPOnboardingScreen, { frame: 'main-frame' })
    },
    openPosition(id: string) {
      this.$navigateTo(LPPositionScreen, { frame: 'main-frame', props: { positionId: id } })
    },
  },
})
</script>
