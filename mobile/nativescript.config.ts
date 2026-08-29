import { NativeScriptConfig } from '@nativescript/core'

export default {
  id: 'app.elsewhere.mobile',
  appResourcesPath: 'App_Resources',
  android: { v8Flags: ['--expose_gc'] },
  webpackConfig: undefined,
} as NativeScriptConfig
