<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="kind === 'virtual' ? 'Create virtual card' : 'Order physical card'" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="20">
          <stack-layout class="card-visual" marginBottom="14">
            <grid-layout columns="*, auto">
              <label col="0" text="ELSEWHERE" fontSize="11" fontWeight="700" class="gold" letterSpacing="2" />
              <label col="1" :text="kind === 'virtual' ? 'VIRTUAL' : 'PHYSICAL'" fontSize="9.5" class="muted" />
            </grid-layout>
            <label class="tnum" fontSize="17" fontWeight="600" color="#f4efe6" letterSpacing="1.5" marginTop="22" text="•••• •••• •••• ••••" />
            <label :text="kind === 'virtual' ? 'VIRTUAL CARD' : 'ELSEWHERE CARD'" fontSize="9.5" class="muted" marginTop="10" />
          </stack-layout>

          <stack-layout class="card">
            <label v-for="(b, i) in bullets" :key="i" class="caption" fontSize="11.5" :text="b" textWrap="true" marginBottom="6" />
          </stack-layout>

          <stack-layout class="card border-soft" orientation="horizontal" marginTop="12" @tap="confirmed = !confirmed">
            <label :text="confirmed ? '☑' : '☐'" fontSize="16" marginRight="10" class="gold-2" verticalAlignment="center" />
            <label class="caption" fontSize="11.5" textWrap="true" class="flex-grow"
                   text="I understand this card spends from my balances and that I'm responsible for keeping details safe." />
          </stack-layout>
        </stack-layout>
      </scroll-view>

      <stack-layout row="2" class="section" paddingBottom="20">
        <ew-button :label="kind === 'virtual' ? 'Create card' : 'Order card'" :isEnabled="confirmed" :busy="busy" @tap="create" />
      </stack-layout>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import CardDetailScreen from './CardDetailScreen.vue'

export default defineComponent({
  components: { EwButton },
  props: { kind: { type: String, default: 'virtual' } },
  data: () => ({ confirmed: false, busy: false }),
  computed: {
    bullets(): string[] {
      return this.kind === 'virtual'
        ? ['✓ Ready instantly — perfect for online subscriptions', '✓ Freeze any time · details shown only after authentication', '✓ Debits your USD balance at authorization']
        : ['✓ Delivered in ~5 business days · tracking included', '✓ Works at terminals & ATMs · tap-to-pay', '✓ Must be activated on arrival']
    },
  },
  methods: {
    async create() {
      this.busy = true
      try {
        const c = this.kind === 'virtual' ? await api.virtualCard() : await api.physicalCard('Elsewhere Card')
        useData().refresh()
        this.$navigateTo(CardDetailScreen, { frame: 'main-frame', props: { cardId: c.id } })
      } catch { /* ignore */ }
      this.busy = false
    },
  },
})
</script>
