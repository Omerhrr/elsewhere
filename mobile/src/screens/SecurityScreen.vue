<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Security" verticalAlignment="center" />
      </stack-layout>
      <scroll-view row="1">
        <stack-layout class="section" paddingTop="16" paddingBottom="30">
          <stack-layout class="card" marginBottom="12">
            <label class="body" fontWeight="700" text="App protection" marginBottom="10" />
            <stack-layout orientation="horizontal" marginBottom="10">
              <label class="body" text="Passcode" flex-grow="1" />
              <label class="pill" :class="on ? 'pill-done' : 'pill-processing'"
                     :text="me?.security?.passcode_set ? 'ON' : 'OFF'" @tap="toggle('passcode_set')" />
            </stack-layout>
            <stack-layout orientation="horizontal">
              <label class="body" text="Biometric unlock" flex-grow="1" />
              <label class="pill" :class="bio ? 'pill-done' : 'pill-processing'"
                     :text="me?.security?.biometrics ? 'ON' : 'OFF'" @tap="toggle('biometrics')" />
            </stack-layout>
          </stack-layout>

          <label class="overline" text="SIGNED-IN DEVICES" marginBottom="8" />
          <stack-layout v-for="d in devices" :key="d.id" class="card" marginBottom="10">
            <stack-layout orientation="horizontal">
              <stack-layout flex-grow="1">
                <label class="body" fontWeight="700" :text="d.name + (d.current ? ' · this device' : '')" />
                <label class="caption" fontSize="10.5" :text="`${d.platform} · ${d.location}`" />
                <label class="caption" fontSize="9.5" :text="`Last active ${when(d.last_active)}`" />
              </stack-layout>
              <label v-if="!d.current" class="neg" fontSize="12" text="Revoke" verticalAlignment="center" @tap="revoke(d.id)" />
            </stack-layout>
          </stack-layout>

          <label class="caption" fontSize="10.5" textWrap="true"
                 text="Sensitive changes always re-check identity before they apply, and sensitive notifications hide amounts (§38)." />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api } from '../services/api'
import { useData } from '../store'

export default defineComponent({
  computed: {
    data() {
      return useData()
    },
    me() {
      return this.data.me
    },
    on(): boolean {
      return !!this.me?.security?.passcode_set
    },
    bio(): boolean {
      return !!this.me?.security?.biometrics
    },
    devices() {
      return this.data.me ? (this as any).deviceList ?? [] : []
    },
  },
  data() {
    return { deviceList: [] as any[] }
  },
  async mounted() {
    await this.loadDevices()
  },
  methods: {
    when(at: number): string {
      return new Date(at).toLocaleString()
    },
    async loadDevices() {
      try {
        const r = await api.devices()
        ;(this as any).deviceList = r.devices
      } catch { /* ignore */ }
    },
    async toggle(key: 'passcode_set' | 'biometrics') {
      const cur = key === 'passcode_set' ? this.on : this.bio
      try {
        await api.patchSecurity({ [key]: !cur })
        this.data.refresh()
      } catch { /* ignore */ }
    },
    async revoke(id: string) {
      try {
        await api.revokeDevice(id)
        await this.loadDevices()
      } catch { /* ignore */ }
    },
  },
})
</script>
