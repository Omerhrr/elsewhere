<template>
  <Page actionBarHidden="true" class="page">
    <stack-layout verticalAlignment="center" padding="28">
      <label class="h1" text="One financial home." textWrap="true" />
      <label class="h1 gold" text="Many currencies." textWrap="true" marginBottom="12" />
      <label class="caption" fontSize="13" textWrap="true" color="#8f9bb3"
             text="Hold, receive, convert, send and spend money across countries — without needing to understand the complexity underneath." marginBottom="36" />

      <stack-layout v-if="mode === 'welcome'">
        <ew-button label="Create your account" @tap="mode = 'signup'" marginBottom="10" />
        <ew-button label="I already have one" variant="ghost" @tap="mode = 'login'" marginBottom="20" />
        <label class="caption" textAlignment="center" text="Interactive prototype · money is simulated" textWrap="true" />
      </stack-layout>

      <stack-layout v-else>
        <template v-if="mode === 'signup'">
          <grid-layout columns="*, 12, *">
            <ew-field col="0" label="First name" v-model="firstName" hint="Omer" />
            <ew-field col="2" label="Last name" v-model="lastName" hint="Adeyemi" />
          </grid-layout>
        </template>
        <ew-field label="Email" v-model="email" hint="you@example.com" marginBottom="12" />
        <ew-field label="Password" v-model="password" hint="••••••••" secure="true" marginBottom="12" />
        <label v-if="err" class="caption neg" :text="err" textWrap="true" marginBottom="10" />
        <ew-button :label="mode === 'signup' ? 'Continue' : 'Sign in'" :busy="busy" @tap="submit" marginBottom="10" />
        <ew-button label="← Back" variant="ghost" @tap="mode = 'welcome'" />
      </stack-layout>
    </stack-layout>
  </Page>
</template>

<script lang="ts">
import { defineComponent } from 'nativescript-vue'
import { api, ApiError } from '../services/api'
import { useAuth, useData } from '../store'
import EwButton from '../components/EwButton.vue'
import EwField from '../components/EwField.vue'
import CreateAccount from './CreateAccountScreen.vue'

export default defineComponent({
  components: { EwButton, EwField },
  data: () => ({
    mode: 'welcome',
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    busy: false,
    err: '',
  }),
  methods: {
    async submit() {
      this.err = ''
      if (this.mode === 'signup') {
        this.$navigateTo(CreateAccount, {
          props: { firstName: this.firstName, lastName: this.lastName, email: this.email, password: this.password },
        })
        return
      }
      this.busy = true
      try {
        const r = await api.login({ email: this.email, password: this.password })
        useAuth().signIn(r.access_token)
        useAuth().completeOnboarding()
        useData().refresh()
      } catch (e) {
        this.err = e instanceof ApiError ? e.message : 'Sign-in failed. Please try again.'
      } finally {
        this.busy = false
      }
    },
  },
})
</script>
