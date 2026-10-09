import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.bikerspot.app',
  appName: 'BikerSpot',
  webDir: 'dist',
  android: {
    // Matches the app's background token (--color-bg) so there is no white flash before the web view paints.
    backgroundColor: '#f6f3ee',
  },
}

export default config
