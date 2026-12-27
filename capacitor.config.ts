import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'de.stempelstudio.app',
  appName: 'Stempel Studio',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#f3efe6',
  },
  plugins: {
    // API-Aufrufe (Anmeldung, Team, Urlaub, Nachrichten) laufen über die native
    // HTTP-Schicht: Sitzungs-Cookies werden dadurch zuverlässig gespeichert.
    CapacitorHttp: {
      enabled: true,
    },
  },
};

export default config;
