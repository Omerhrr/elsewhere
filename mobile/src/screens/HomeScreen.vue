<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="*, 62">
      <!-- content -->
      <scroll-view row="0">
        <stack-layout paddingBottom="20">
          <home-panel v-show="tab === 'home'" />
          <payments-panel v-show="tab === 'payments'" />
          <cards-panel v-show="tab === 'cards'" />
          <activity-panel v-show="tab === 'activity'" />
          <profile-panel v-show="tab === 'profile'" />
        </stack-layout>
      </scroll-view>

      <!-- bottom nav (§5 IA) -->
      <grid-layout row="1" columns="*,*,*,*,*" class="midnight" borderTopWidth="1" borderTopColor="rgba(201,169,110,0.16)">
        <stack-layout v-for="t in tabs" :key="t.id" :col="t.col" @tap="tab = t.id" padding="10">
          <label :text="t.icon" fontSize="17" :class="tab === t.id ? 'gold' : 'muted'" textAlignment="center" />
          <label :text="t.label" fontSize="9.5" :class="tab === t.id ? 'gold-2' : 'muted'" textAlignment="center" />
        </stack-layout>
      </grid-layout>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import HomePanel from './HomePanel.vue'
import PaymentsPanel from './PaymentsPanel.vue'
import CardsPanel from './CardsPanel.vue'
import ActivityPanel from './ActivityPanel.vue'
import ProfilePanel from './ProfilePanel.vue'

export default defineComponent({
  components: { HomePanel, PaymentsPanel, CardsPanel, ActivityPanel, ProfilePanel },
  data: () => ({
    tab: 'home',
    tabs: [
      { id: 'home', label: 'Home', icon: '⌂', col: 0 },
      { id: 'payments', label: 'Payments', icon: '⇄', col: 1 },
      { id: 'cards', label: 'Cards', icon: '▣', col: 2 },
      { id: 'activity', label: 'Activity', icon: '≡', col: 3 },
      { id: 'profile', label: 'Profile', icon: '◉', col: 4 },
    ],
  }),
})
</script>
