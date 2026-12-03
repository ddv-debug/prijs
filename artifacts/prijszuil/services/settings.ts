import AsyncStorage from "@react-native-async-storage/async-storage";

const KEYS = {
  SERVER_URL: "@pk:server_url",
  PIN: "@pk:admin_pin",
  RETURN_TIMER: "@pk:return_timer",
  KEEP_AWAKE: "@pk:keep_awake",
  KIOSK_MODE: "@pk:kiosk_mode",
  LAST_SYNC_TIME: "@pk:last_sync_time",
  LAST_SYNC_COUNT: "@pk:last_sync_count",
  LAST_SYNC_ATTEMPT: "@pk:last_sync_attempt",
  LAST_ERROR: "@pk:last_error",
};

// Verified published API address. Installed kiosks must not inherit the
// temporary EXPO_PUBLIC_DOMAIN used by the development preview.
export const DEFAULT_SERVER_URL =
  "https://price-tag-builder.replit.app/api/drive-sync";

// Oude placeholder-URL die vervangen moet worden bij migratie
export const LEGACY_PLACEHOLDER_URL = "https://voorbeeld.nl/prijslijst/products.csv";
export const DEFAULT_PIN = "1234";
export const DEFAULT_RETURN_TIMER = 10;

export async function getServerUrl(): Promise<string> {
  return (await AsyncStorage.getItem(KEYS.SERVER_URL)) ?? DEFAULT_SERVER_URL;
}
export async function setServerUrl(url: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.SERVER_URL, url);
}

export async function getPin(): Promise<string> {
  return (await AsyncStorage.getItem(KEYS.PIN)) ?? DEFAULT_PIN;
}
export async function setPin(pin: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.PIN, pin);
}

export async function getReturnTimer(): Promise<number> {
  const val = await AsyncStorage.getItem(KEYS.RETURN_TIMER);
  return val ? parseInt(val, 10) : DEFAULT_RETURN_TIMER;
}
export async function setReturnTimer(seconds: number): Promise<void> {
  await AsyncStorage.setItem(KEYS.RETURN_TIMER, String(seconds));
}

export async function getKeepAwake(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS.KEEP_AWAKE)) === "true";
}
export async function setKeepAwake(val: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.KEEP_AWAKE, val ? "true" : "false");
}

export async function getKioskMode(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEYS.KIOSK_MODE)) === "true";
}
export async function setKioskMode(val: boolean): Promise<void> {
  await AsyncStorage.setItem(KEYS.KIOSK_MODE, val ? "true" : "false");
}

export async function getLastSyncTime(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.LAST_SYNC_TIME);
}
export async function setLastSyncTime(val: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.LAST_SYNC_TIME, val);
}

export async function getLastSyncCount(): Promise<number> {
  const val = await AsyncStorage.getItem(KEYS.LAST_SYNC_COUNT);
  return val ? parseInt(val, 10) : 0;
}
export async function setLastSyncCount(count: number): Promise<void> {
  await AsyncStorage.setItem(KEYS.LAST_SYNC_COUNT, String(count));
}

export async function getLastSyncAttempt(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.LAST_SYNC_ATTEMPT);
}
export async function setLastSyncAttempt(val: string): Promise<void> {
  await AsyncStorage.setItem(KEYS.LAST_SYNC_ATTEMPT, val);
}

export async function getLastError(): Promise<string | null> {
  return AsyncStorage.getItem(KEYS.LAST_ERROR);
}
export async function setLastError(err: string | null): Promise<void> {
  if (err) {
    await AsyncStorage.setItem(KEYS.LAST_ERROR, err);
  } else {
    await AsyncStorage.removeItem(KEYS.LAST_ERROR);
  }
}
