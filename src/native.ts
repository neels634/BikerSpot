// Native-shell glue for the Capacitor Android app. Does nothing when the app runs in a normal browser.
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'

export function setupNative() {
  if (!Capacitor.isNativePlatform()) return
  // Android's hardware back button closes the app by default; walk the router history first, like a browser would.
  App.addListener('backButton', ({ canGoBack }) => {
    if (canGoBack) window.history.back()
    else App.exitApp()
  })
}
