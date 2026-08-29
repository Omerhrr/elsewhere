/**
 * Elsewhere — NativeScript-Vue 3 entry.
 * createApp().start() boots the root App.vue (Frame + screens).
 */
import { createApp } from 'nativescript-vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import './app.scss'

const app = createApp(App)
app.use(createPinia())
app.start()
