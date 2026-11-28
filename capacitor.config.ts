import type { CapacitorConfig } from "@capacitor/cli";

/**
 * Native apps (App Store / Google Play). The app loads your live Vivi2 site, so every
 * update you deploy to Vercel reaches the apps without a new store release.
 * Set CAP_SERVER_URL to your production domain before running `npx cap sync`.
 */
const config: CapacitorConfig = {
  appId: "com.vivi2.app",
  appName: "Vivi2",
  webDir: "cap-web",
  server: {
    url: process.env.CAP_SERVER_URL || "https://vivi2.vercel.app",
    cleartext: false,
    errorPath: "index.html",
  },
  ios: { contentInset: "never", backgroundColor: "#000000" },
  android: { backgroundColor: "#000000" },
};

export default config;
