/** Where the game is running. Inside the Android app the pages come from the phone itself, so accounts and parties use the online server. */
export const NATIVE = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();
export const ONLINE = 'thelastkingdom.onrender.com';
