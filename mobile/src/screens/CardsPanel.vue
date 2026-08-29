<template>
  <stack-layout class="section" paddingTop="24">
    <label class="h3" text="Cards" marginBottom="2" />
    <label class="caption" text="Spend straight from your balances, with real controls." marginBottom="16" />

    <stack-layout v-for="c in data.cards" :key="c.id" class="card-visual" marginBottom="12" @tap="openCard(c.id)">
      <grid-layout columns="*, auto">
        <label col="0" text="ELSEWHERE" fontSize="11" fontWeight="700" class="gold" letterSpacing="2" />
        <label col="1" :text="c.kind === 'virtual' ? 'VIRTUAL' : 'PHYSICAL'" fontSize="9.5" class="muted" />
      </grid-layout>
      <label class="tnum" fontSize="17" fontWeight="600" color="#f4efe6" letterSpacing="1.5" marginTop="22"
            :text="`•••• •••• •••• ${c.last4}`" />
      <grid-layout columns="*, auto" marginTop="10">
        <stack-layout col="0">
          <label :text="c.label.toUpperCase()" fontSize="9.5" class="muted" />
          <label :text="`EXP ${c.expiry}`" fontSize="9.5" class="muted" />
        </stack-layout>
        <label col="1" v-if="c.frozen" text="❄ FROZEN" fontSize="9.5" class="unknown" verticalAlignment="center" />
      </grid-layout>
    </stack-layout>

    <label v-if="data.cards.length === 0" class="caption" textAlignment="center" textWrap="true"
           text="No cards yet — create a virtual card instantly, or order a physical one to your door." marginBottom="14" />

    <grid-layout columns="*,10,*">
      <ew-button col="0" label="+ Virtual card" variant="ghost" @tap="newCard('virtual')" />
      <ew-button col="2" label="Get physical card" variant="ghost" @tap="newCard('physical')" />
    </grid-layout>
  </stack-layout>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import CardNewScreen from './CardNewScreen.vue'
import CardDetailScreen from './CardDetailScreen.vue'

export default defineComponent({
  components: { EwButton },
  computed: {
    data() {
      return useData()
    },
  },
  methods: {
    newCard(kind: string) {
      this.$navigateTo(CardNewScreen, { frame: 'main-frame', props: { kind } })
    },
    openCard(id: string) {
      this.$navigateTo(CardDetailScreen, { frame: 'main-frame', props: { cardId: id } })
    },
  },
})
</script>
