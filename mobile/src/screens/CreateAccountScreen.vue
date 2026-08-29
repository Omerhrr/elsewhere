<template>
  <Page actionBarHidden="true" class="page">
    <stack-layout padding="28" paddingTop="60">
      <label class="h2" text="Create account" marginBottom="4" />
      <label class="caption" fontSize="12" textWrap="true" text="Progressive onboarding — inside in under a minute." marginBottom="20" />

      <grid-layout columns="*, 12, *" marginBottom="12">
        <ew-field col="0" label="First name" v-model="firstName" hint="Omer" />
        <ew-field col="2" label="Last name" v-model="lastName" hint="Adeyemi" />
      </grid-layout>
      <ew-field label="Email" v-model="email" hint="you@example.com" marginBottom="12" />
      <ew-field label="Password" v-model="password" hint="At least 6 characters" secure="true" marginBottom="16" />

      <label v-if="err" class="caption neg" :text="err" textWrap="true" marginBottom="10" />

      <ew-button label="Create account & explore with demo funds" :busy="busy" @tap="submit" marginBottom="10" />
      <label class="caption" fontSize="10.5" textWrap="true" color="#8f9bb3"
             text="Demo funds seed realistic history (deposits, a card spend, an FX conversion). Prototype only — clearly marked." />
    </stack-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, ApiError } from '../services/api'
import { useAuth, useData } from '../store'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'
import VerifyContact from './VerifyContactScreen.vue'

export default defineComponent({
  components: { EwButton, EwField },
  props: {
    firstName: { type: String, default: '' },
    lastName: { type: String, default: '' },
    email: { type: String, default: '' },
    password: { type: String, default: '' },
  },
  data: () => ({ first: '', last: '', mail: '', pass: '', busy: false, err: '' }),
  created() {
    this.first = this.firstName
    this.last = this.lastName
    this.mail = this.email
    this.pass = this.password
  },
  methods: {
    async submit() {
      this.err = ''
      if (!this.first.trim() || !this.mail.trim() || this.pass.length < 6) {
        this.err = 'Enter your name, email and a password of at least 6 characters.'
        return
      }
      this.busy = true
      try {
        const r = await api.register({
          email: this.mail, password: this.pass,
          first_name: this.first, last_name: this.last || '—', with_demo_funds: true,
        })
        useAuth().signIn(r.access_token)
        this.$navigateTo(VerifyContact, { clearHistory: true, frame: 'main-frame' })
      } catch (e) {
        this.err = e instanceof ApiError ? e.message : 'Could not create the account.'
      } finally {
        this.busy = false
      }
    },
  },
})
</script>
