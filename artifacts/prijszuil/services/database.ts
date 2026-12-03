import AsyncStorage from "@react-native-async-storage/async-storage";

export interface Product {
  barcode: string;
  artikelnummer: string;
  omschrijving: string;
  prijs_excl: number;
  prijs_incl: number;
}

export interface TechLogEntry {
  id: number;
  timestamp: string;
  type: string;
  message: string;
}

const TECHLOG_KEY = "@pk:techlog_web";
const PRODUCTS_KEY = "@pk:products_v2";

// Fast lookups use memory; the last completed sync is restored from storage.
let _productsCache: Map<string, Product> | null = null;

function getProductsMap(): Map<string, Product> {
  if (!_productsCache) _productsCache = new Map();
  return _productsCache;
}

export function findProduct(barcode: string): Product | null {
  const clean = barcode.replace(/[\s\r\n]/g, "");
  return getProductsMap().get(clean) ?? null;
}

export function getArticleCount(): number {
  return getProductsMap().size;
}

/** Pre-seed het geheugen vanuit gebundeld JSON — razendsnel, geen I/O. */
export function seedCacheOnly(products: Product[]): void {
  _productsCache = new Map(products.map((p) => [p.barcode, p]));
}

export async function restoreProducts(): Promise<boolean> {
  const raw = await AsyncStorage.getItem(PRODUCTS_KEY);
  if (!raw) return false;
  const products = JSON.parse(raw) as Product[];
  if (!Array.isArray(products) || !products.length) return false;
  seedCacheOnly(products);
  return true;
}

/** Persist first so a completed sync survives an app restart. */
export async function replaceAllProducts(products: Product[]): Promise<void> {
  await AsyncStorage.setItem(PRODUCTS_KEY, JSON.stringify(products));
  _productsCache = new Map(products.map((p) => [p.barcode, p]));
}

export async function addTechLog(
  type: "SCAN" | "SYNC" | "ERROR" | "INFO",
  message: string
): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(TECHLOG_KEY);
    const log: TechLogEntry[] = raw ? JSON.parse(raw) : [];
    const entry: TechLogEntry = {
      id: Date.now(),
      timestamp: new Date().toISOString(),
      type,
      message,
    };
    log.unshift(entry);
    const trimmed = log.slice(0, 1000);
    await AsyncStorage.setItem(TECHLOG_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore
  }
}

export async function getTechLog(): Promise<TechLogEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(TECHLOG_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

export async function clearTechLog(): Promise<void> {
  try {
    await AsyncStorage.removeItem(TECHLOG_KEY);
  } catch {
    // ignore
  }
}
