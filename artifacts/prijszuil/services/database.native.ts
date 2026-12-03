import * as SQLite from "expo-sqlite";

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

// ─── In-memory product cache ───────────────────────────────────────────────────
// Producten leven primair in geheugen voor O(1) opzoeksnelheid.
// SQLite wordt alleen gebruikt als persistente achtergrondopslag.
let _cache: Map<string, Product> | null = null;

function getCache(): Map<string, Product> {
  if (!_cache) _cache = new Map();
  return _cache;
}

/** Pre-seed het geheugen vanuit gebundeld JSON — geen SQLite, razendsnel. */
export function seedCacheOnly(products: Product[]): void {
  _cache = new Map(products.map((p) => [p.barcode, p]));
}

/** Restore the last durable sync before deciding today's download is unnecessary. */
export async function restoreProducts(): Promise<boolean> {
  const db = await getDb();
  const products = await db.getAllAsync<Product>("SELECT * FROM products");
  if (!products.length) return false;
  seedCacheOnly(products);
  return true;
}

/** Synchrone opzoeking via in-memory cache — direct resultaat, geen I/O. */
export function findProduct(barcode: string): Product | null {
  const clean = barcode.replace(/[\s\r\n]/g, "");
  return getCache().get(clean) ?? null;
}

/** Huidig aantal artikelen in het geheugen. */
export function getArticleCount(): number {
  return getCache().size;
}

/** Save atomically before acknowledging sync; old prices remain scannable. */
export async function replaceAllProducts(products: Product[]): Promise<void> {
  // Only acknowledge sync after a durable transaction; scanning stays available.
  await _persistToSQLite(products);
  _cache = new Map(products.map((p) => [p.barcode, p]));
}

// ─── SQLite database ───────────────────────────────────────────────────────────
let _db: SQLite.SQLiteDatabase | null = null;
let _dbReady: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!_dbReady) {
    _dbReady = openDb().catch((err) => {
      _db = null;
      _dbReady = null;
      throw err;
    });
  }
  return _dbReady;
}

async function openDb(): Promise<SQLite.SQLiteDatabase> {
  if (_db) return _db;
  _db = await SQLite.openDatabaseAsync("prijszuil.db");
  await _db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS products (
      barcode TEXT PRIMARY KEY,
      artikelnummer TEXT NOT NULL,
      omschrijving TEXT NOT NULL,
      prijs_excl REAL NOT NULL DEFAULT 0,
      prijs_incl REAL NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS idx_barcode ON products (barcode);
    CREATE TABLE IF NOT EXISTS tech_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      timestamp TEXT NOT NULL,
      type TEXT NOT NULL,
      message TEXT NOT NULL
    );
  `);
  try { await _db.execAsync("ALTER TABLE products ADD COLUMN prijs_excl REAL NOT NULL DEFAULT 0"); } catch { /* al aanwezig */ }
  try { await _db.execAsync("ALTER TABLE products ADD COLUMN prijs_incl REAL NOT NULL DEFAULT 0"); } catch { /* al aanwezig */ }
  return _db;
}

async function _persistToSQLite(products: Product[]): Promise<void> {
  const db = await getDb();
  // 180 * 5 parameters stays below SQLite's conservative 999-variable limit.
  const CHUNK = 180;
  await db.withTransactionAsync(async () => {
    await db.runAsync("DELETE FROM products");
    for (let i = 0; i < products.length; i += CHUNK) {
      const chunk = products.slice(i, i + CHUNK);
      const placeholders = chunk.map(() => "(?,?,?,?,?)").join(",");
      const vals = chunk.flatMap((p) => [
        p.barcode, p.artikelnummer, p.omschrijving, p.prijs_excl, p.prijs_incl,
      ]);
      await db.runAsync(
        `INSERT OR REPLACE INTO products (barcode,artikelnummer,omschrijving,prijs_excl,prijs_incl) VALUES ${placeholders}`,
        vals
      );
    }
  });
}

// ─── Tech log (blijft asynchroon via SQLite) ──────────────────────────────────
export async function addTechLog(
  type: "SCAN" | "SYNC" | "ERROR" | "INFO",
  message: string
): Promise<void> {
  const db = await getDb();
  const ts = new Date().toISOString();
  await db.runAsync(
    "INSERT INTO tech_log (timestamp, type, message) VALUES (?, ?, ?)",
    [ts, type, message]
  );
  await db.runAsync(
    "DELETE FROM tech_log WHERE id NOT IN (SELECT id FROM tech_log ORDER BY id DESC LIMIT 1000)"
  );
}

export async function getTechLog(): Promise<TechLogEntry[]> {
  const db = await getDb();
  return db.getAllAsync<TechLogEntry>(
    "SELECT id, timestamp, type, message FROM tech_log ORDER BY id DESC"
  );
}

export async function clearTechLog(): Promise<void> {
  const db = await getDb();
  await db.runAsync("DELETE FROM tech_log");
}
