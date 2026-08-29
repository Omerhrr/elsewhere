<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" :text="card?.label ?? 'Card'" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <stack-layout class="card-visual">
            <grid-layout columns="*, auto">
              <label col="0" text="ELSEWHERE" fontSize="11" fontWeight="700" class="gold" letterSpacing="2" />
              <label col="1" :text="card?.kind === 'virtual' ? 'VIRTUAL' : 'PHYSICAL'" fontSize="9.5" class="muted" />
            </grid-layout>
            <label class="tnum" fontSize="17" fontWeight="600" color="#f4efe6" letterSpacing="1.5" marginTop="22"
                  :text="revealed ? `4311 8842 •••• ${card?.last4}` : `•••• •••• •••• ${card?.last4}`" />
            <grid-layout columns="*, auto" marginTop="10">
              <stack-layout col="0">
                <label :text="(card?.label ?? '').toUpperCase()" fontSize="9.5" class="muted" />
                <label :text="`EXP ${card?.expiry}${revealed ? ' · CVV ' + card?.cvv : ''}`" fontSize="9.5" class="muted" />
              </stack-layout>
              <label col="1" v-if="card?.frozen" text="❄ FROZEN" fontSize="9.5" class="unknown" verticalAlignment="center" />
            </grid-layout>
          </stack-layout>

          <grid-layout columns="*,10,*" marginTop="12" marginBottom="12">
            <ew-button col="0" :label="revealed ? 'Hide details' : 'Reveal details'" variant="ghost" @tap="revealed = !revealed" />
            <ew-button col="2" :label="card?.frozen ? 'Unfreeze' : '❄ Freeze'" variant="ghost" @tap="toggleFreeze" />
          </grid-layout>

          <!-- §23 shipment tracking -->
          <stack-layout v-if="card?.shipping" class="card" marginBottom="12">
            <label class="body" fontWeight="600" :text="`Delivery — ${card.shipping.courier}`" marginBottom="10" />
            <stack-layout orientation="horizontal">
              <stack-layout v-for="(s, i) in shipSteps" :key="i" class="flex-grow" marginRight="4">
                <stack-layout :style="{ backgroundColor: s.done ? '#3ecf8e' : '#16294a', height: '5', borderRadius: '3' }" />
                <label :text="s.label" fontSize="8" :class="s.done ? 'pos' : 'muted'" textWrap="true" marginTop="4" />
              </stack-layout>
            </stack-layout>
          </stack-layout>

          <!-- §25 controls -->
          <stack-layout v-if="isActive" class="card" marginBottom="12">
            <label class="overline" text="CARD CONTROLS" marginBottom="8" />
            <stack-layout v-for="c in controlRows" :key="c.key" orientation="horizontal" marginBottom="10" @tap="toggleControl(c.key)">
              <label class="body flex-grow" fontSize="13" :text="c.label" />
              <label :text="c.on ? 'ON' : 'OFF'" fontSize="11" fontWeight="700" :class="c.on ? 'gold-2' : 'muted'" verticalAlignment="center" />
            </stack-layout>
          </stack-layout>

          <!-- §27–29 demo scenarios -->
          <stack-layout v-if="isActive" class="card" marginBottom="12">
            <label class="body" fontWeight="600" text="Simulate live card activity (demo)" marginBottom="4" />
            <label class="caption" fontSize="11" textWrap="true" marginBottom="10"
                  text="Watch a real authorization land on this card — hold on balance, capture, settle." />
            <grid-layout columns="*,10,*">
              <ew-button col="0" label="Random purchase" variant="ghost" :busy="busy" @tap="purchase" />
              <ew-button col="2" label="Hotel hold $300" variant="ghost" :busy="busy" @tap="hold" />
            </grid-layout>
            <label class="caption" fontSize="9.5" textWrap="true" marginTop="8"
                  text="Hotel hold: $300 held → final capture $260 → $40 released to Available." />
          </stack-layout>

          <ew-button label="Replace card" variant="danger" @tap="replaceCard" />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'

export default defineComponent({
  components: { EwButton },
  props: { cardId: { type: String, required: true } },
  data: () => ({ revealed: false, busy: false }),
  computed: {
    data() {
      return useData()
    },
    card() {
      return this.data.cards.find((c) => c.id === this.cardId)
    },
    isActive(): boolean {
      return this.card?.status === 'active' && !this.card?.frozen
    },
    shipSteps(): { label: string; done: boolean }[] {
      const steps = this.card?.shipping?.steps ?? []
      return steps.filter((s) => s.label !== 'Activated').map((s) => ({ label: s.label, done: s.state === 'done' }))
    },
    controlRows(): { key: string; label: string; on: boolean }[] {
      const c = this.card?.controls
      if (!c) return []
      return [
        { key: 'online', label: 'Online payments', on: c.online },
        { key: 'contactless', label: 'Contactless', on: c.contactless },
        { key: 'atm', label: 'ATM withdrawals', on: c.atm },
        { key: 'international', label: 'International payments', on: c.international },
      ]
    },
  },
  methods: {
    async toggleFreeze() {
      if (!this.card) return
      this.busy = true
      try {
        if (this.card.frozen) await api.unfreezeCard(this.card.id)
        else await api.freezeCard(this.card.id)
        this.data.refresh()
      } catch { /* ignore */ }
      this.busy = false
    },
    async toggleControl(key: string) {
      if (!this.card) return
      const current = (this.card.controls as unknown as Record<string, boolean>)[key]
      try {
        await api.patchControl(this.card.id, key, !current)
        this.data.refresh()
      } catch { /* ignore */ }
    },
    async purchase() {
      if (!this.card) return
      this.busy = true
      try { await api.purchaseSim(this.card.id); this.data.refresh() } catch { /* ignore */ }
      this.busy = false
    },
    async hold() {
      if (!this.card) return
      this.busy = true
      try { await api.holdSim(this.card.id); this.data.refresh() } catch { /* ignore */ }
      this.busy = false
    },
    async replaceCard() {
      if (!this.card) return
      try {
        await api.replaceCard(this.card.id, 'lost')
        this.data.refresh()
        this.$navigateBack()
      } catch { /* ignore */ }
    },
  },
})
</script>
