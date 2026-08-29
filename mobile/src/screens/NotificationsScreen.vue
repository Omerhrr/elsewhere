<template>
  <Page actionBarHidden="true" class="page">
    <grid-layout rows="auto, auto, *">
      <stack-layout row="0" orientation="horizontal" padding="16" class="midnight">
        <label text="←" class="gold-2" fontSize="17" marginRight="12" verticalAlignment="center" @tap="$navigateBack" />
        <label class="title" text="Notifications" verticalAlignment="center" />
      </stack-layout>
      <stack-layout row="1" padding="16 16 0 16">
        <label class="caption" fontSize="11" textWrap="true"
               text="Financial alerts are lock-screen-safe: no full account numbers, no sensitive detail (§38)." />
      </stack-layout>
      <scroll-view row="2">
        <stack-layout class="section" paddingTop="12" paddingBottom="30">
          <stack-layout v-for="n in data.notifs" :key="n.id" class="card" marginBottom="10"
                        :opacity="n.read ? 0.65 : 1" @tap="read(n)">
            <stack-layout orientation="horizontal">
              <label class="body" fontWeight="700" :opacity="n.read ? 0.8 : 1" :text="n.title" flex-grow="1" textWrap="true" />
              <label v-if="!n.read" text="●" class="gold-2" fontSize="10" />
            </stack-layout>
            <label class="caption" fontSize="11.5" marginTop="4" :text="n.body" textWrap="true" />
            <label class="caption" fontSize="9.5" marginTop="6" :text="when(n.created_at)" />
          </stack-layout>
          <label v-if="data.notifs.length === 0" class="caption" textAlignment="center" marginTop="30"
                 text="Nothing yet. Money, card and security updates land here." />
        </stack-layout>
      </scroll-view>
    </grid-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, Notif } from '../services/api'
import { useData } from '../store'

export default defineComponent({
  computed: {
    data() {
      return useData()
    },
  },
  methods: {
    when(at: number): string {
      return new Date(at).toLocaleString()
    },
    async read(n: Notif) {
      if (n.read) return
      try {
        await api.markRead(n.id)
        this.data.refresh()
      } catch { /* ignore */ }
    },
  },
})
</script>
