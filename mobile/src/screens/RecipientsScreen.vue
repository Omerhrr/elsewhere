<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *, auto">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="adding ? (adding = false) : $navigateBack()" />
        <label class="title" :text="adding ? 'New recipient' : 'Recipients'" verticalAlignment="center" />
      </stack-layout>

      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <template v-if="!adding">
            <stack-layout v-for="r in data.recipients" :key="r.id" class="card border-soft" marginBottom="8" orientation="horizontal">
              <label :text="r.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()" fontSize="12" fontWeight="700"
                     class="midnight-3 gold-2" borderRadius="999" width="36" height="36" textAlignment="center" marginRight="12" verticalAlignment="center" />
              <stack-layout class="flex-grow">
                <label class="body" fontSize="13.5" :text="r.name + (r.verified ? ' ✓' : '')" />
                <label class="caption" fontSize="11" :text="r.detail" textWrap="false" />
              </stack-layout>
            </stack-layout>
            <ew-button label="+ Add external recipient" variant="ghost" @tap="adding = true" />
            <label class="caption" fontSize="11" textWrap="true" marginTop="10"
                   text="The recipient never needs Elsewhere — you experience one workflow, we deliver to their bank, wallet or mobile-money rail." />
          </template>

          <template v-else>
            <ew-field label="Full name" v-model="name" hint="John Doe" marginBottom="12" />
            <label class="overline" text="CURRENCY" marginBottom="6" />
            <grid-layout columns="*,8,*,8,*" marginBottom="12">
              <button v-for="(c, i) in ccys" :key="c" :col="i * 2" :text="c" :class="['btn-chip', ccy === c ? 'chip-on' : '']" @tap="ccy = c" />
            </grid-layout>
            <ew-field label="Account number" v-model="account" hint="0123456789" numeric="true" marginBottom="12" />
            <ew-button label="Save recipient" :busy="busy" @tap="save" />
          </template>
        </stack-layout>
      </scroll-view>
      <stack-layout row="2" />
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'

export default defineComponent({
  components: { EwButton, EwField },
  data: () => ({ adding: false, name: '', ccy: 'NGN', ccys: ['NGN', 'EUR', 'USD'], account: '', busy: false }),
  computed: {
    data() {
      return useData()
    },
  },
  methods: {
    async save() {
      if (!this.name.trim() || this.account.length < 6) return
      this.busy = true
      try {
        await api.addRecipient({
          name: this.name, kind: 'bank', currency: this.ccy,
          detail: `${this.ccy} bank account •••• ${this.account.slice(-4)}`,
          last4: this.account.slice(-4),
          bank: this.ccy === 'NGN' ? 'GTBank' : this.ccy === 'EUR' ? 'Santander' : 'Chase',
        })
        this.data.refresh()
        this.adding = false
        this.name = ''
        this.account = ''
      } catch { /* ignore */ }
      this.busy = false
    },
  },
})
</script>

<style scoped>
.btn-chip {
  background-color: #0f2038;
  color: #8f9bb3;
  border-radius: 12;
  border-width: 1;
  border-color: rgba(201,169,110,0.16);
  font-size: 13;
  font-weight: 700;
  height: 42;
}
.chip-on {
  background-color: rgba(201,169,110,0.12);
  color: #e3c88f;
  border-color: #c9a96e;
}
</style>
