/**
 * True inside the App Store / Google Play app (Capacitor). The stores require their own
 * billing for digital purchases inside apps, so the native apps don't show Stripe checkouts:
 * people buy Premium, memberships and tips on the website, and the app unlocks automatically.
 */
export function isNativeApp(): boolean {
  if (typeof window === "undefined") return false;
  const cap = (window as Window & { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  return Boolean(cap?.isNativePlatform?.());
}
