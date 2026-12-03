import { Product, replaceAllProducts, addTechLog, getArticleCount, seedCacheOnly } from "./database";
import { getLocalProducts } from "./localCsv";
import {
  setLastSyncTime,
  setLastSyncCount,
  setLastSyncAttempt,
  setLastError,
  getServerUrl,
} from "./settings";

export interface SyncResult {
  success: boolean;
  count: number;
  error?: string;
  warnings?: string[];
}

function parsePrice(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  const val = parseFloat(cleaned);
  return isNaN(val) ? null : val;
}

function splitLine(line: string): string[] {
  // Support both comma and semicolon delimiters
  if (line.includes(";")) return line.split(";");
  return line.split(",");
}

export function parseCSV(text: string): {
  products: Product[];
  warnings: string[];
  error?: string;
} {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (lines.length === 0) {
    return { products: [], warnings: [], error: "Leeg CSV bestand" };
  }

  const header = splitLine(lines[0].toLowerCase()).map((h) => h.trim().replace(/^"|"$/g, ""));
  const barcodeIdx = header.indexOf("barcode");
  const nummerIdx = header.indexOf("artikelnummer");
  const omschrijvingIdx = header.indexOf("omschrijving");
  // Support old single "prijs" column and new excl/incl columns
  const prijsIdx = header.indexOf("prijs");
  const prijsExclIdx = header.indexOf("prijs_excl");
  const prijsInclIdx = header.indexOf("prijs_incl");

  if (barcodeIdx < 0 || nummerIdx < 0 || omschrijvingIdx < 0) {
    return {
      products: [],
      warnings: [],
      error: `Ongeldige kolomnamen. Verwacht: barcode, artikelnummer, omschrijving, prijs_excl, prijs_incl. Gevonden: ${lines[0]}`,
    };
  }

  if (prijsIdx < 0 && prijsExclIdx < 0 && prijsInclIdx < 0) {
    return {
      products: [],
      warnings: [],
      error: `Geen prijskolom gevonden. Verwacht: prijs, prijs_excl of prijs_incl. Gevonden: ${lines[0]}`,
    };
  }

  const products: Product[] = [];
  const seen = new Map<string, number>();
  const productIndexByBarcode = new Map<string, number>();
  const warnings: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const parts = splitLine(lines[i]).map((p) => p.trim().replace(/^"|"$/g, ""));
    const barcode = (parts[barcodeIdx] ?? "").trim();
    const artikelnummer = (parts[nummerIdx] ?? "").trim();
    const omschrijving = (parts[omschrijvingIdx] ?? "").trim();

    if (!barcode || !artikelnummer || !omschrijving) continue;

    let prijs_excl = 0;
    let prijs_incl = 0;

    if (prijsExclIdx >= 0 && prijsInclIdx >= 0) {
      const excl = parsePrice(parts[prijsExclIdx] ?? "");
      const incl = parsePrice(parts[prijsInclIdx] ?? "");
      if (excl === null || incl === null) {
        warnings.push(`Regel ${i + 1}: ongeldige prijs voor barcode ${barcode}`);
        continue;
      }
      prijs_excl = excl;
      prijs_incl = incl;
    } else if (prijsInclIdx >= 0) {
      const incl = parsePrice(parts[prijsInclIdx] ?? "");
      if (incl === null) {
        warnings.push(`Regel ${i + 1}: ongeldige prijs voor barcode ${barcode}`);
        continue;
      }
      prijs_incl = incl;
      prijs_excl = Math.round(incl / 1.21 * 10000) / 10000;
    } else if (prijsIdx >= 0) {
      // Legacy format: single "prijs" column — treat as incl BTW
      const incl = parsePrice(parts[prijsIdx] ?? "");
      if (incl === null) {
        warnings.push(`Regel ${i + 1}: ongeldige prijs voor barcode ${barcode}`);
        continue;
      }
      prijs_incl = incl;
      prijs_excl = Math.round(incl / 1.21 * 10000) / 10000;
    }

    if (seen.has(barcode)) {
      warnings.push(`Dubbele barcode op regel ${i + 1}: ${barcode} (vorige regel ${seen.get(barcode)})`);
    }
    seen.set(barcode, i + 1);

    const idx = productIndexByBarcode.get(barcode);
    if (idx !== undefined) {
      products[idx] = { barcode, artikelnummer, omschrijving, prijs_excl, prijs_incl };
    } else {
      productIndexByBarcode.set(barcode, products.length);
      products.push({ barcode, artikelnummer, omschrijving, prijs_excl, prijs_incl });
    }
  }

  return { products, warnings };
}

export async function syncProducts(urlOverride?: string): Promise<SyncResult> {
  const url = urlOverride ?? (await getServerUrl());
  const now = new Date().toISOString();
  await setLastSyncAttempt(now);

  const useLocal = !url || !url.startsWith("http");

  // --- Lokale fallback als geen URL ingesteld ---
  if (useLocal) {
    try {
      const products = getLocalProducts() as Product[];
      if (products.length === 0) throw new Error("Geen artikelen in lokaal bestand");

      await replaceAllProducts(products);
      await setLastSyncTime(now);
      await setLastSyncCount(products.length);
      await setLastError(null);
      await addTechLog(
        "SYNC",
        `Lokaal bestand geladen: ${products.length} artikelen`
      );
      return { success: true, count: products.length, warnings: [] };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      await setLastError(msg);
      await addTechLog("ERROR", `Lokaal bestand laden mislukt: ${msg}`);
      return { success: false, count: 0, error: msg };
    }
  }

  // --- Sync van server URL ---
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 30000);

    let text: string;
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        headers: { Accept: "text/csv,text/plain,*/*" },
      });
      if (!response.ok) {
        throw new Error(`Server antwoordde met HTTP ${response.status}`);
      }
      text = await response.text();
    } finally {
      clearTimeout(timeoutId);
    }

    if (!text || text.trim().length === 0) {
      throw new Error("Server stuurde een leeg bestand");
    }

    const { products, warnings, error } = parseCSV(text);
    if (error) throw new Error(error);

    if (products.length === 0) {
      throw new Error("Geen geldige artikelen gevonden in het CSV bestand");
    }

    await replaceAllProducts(products);
    await setLastSyncTime(now);
    await setLastSyncCount(products.length);
    await setLastError(null);

    const warnMsg =
      warnings.length > 0
        ? ` (${warnings.length} waarschuwing${warnings.length > 1 ? "en" : ""})`
        : "";
    await addTechLog(
      "SYNC",
      `Synchronisatie geslaagd: ${products.length} artikelen${warnMsg}`
    );

    return { success: true, count: products.length, warnings };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await setLastError(msg);
    await addTechLog("ERROR", `Synchronisatie mislukt: ${msg}`);

    // Keep newer saved prices on errors; never overwrite them with the bundle.
    if (getArticleCount() > 0) {
      return { success: false, count: getArticleCount(), error: `${msg} — bestaande prijzen behouden` };
    }
    // --- Fallback alleen als er helemaal geen prijzen beschikbaar zijn ---
    await addTechLog("INFO", "Server niet bereikbaar, probeer lokaal bestand...");
    try {
      const localProducts = getLocalProducts() as Product[];
      if (localProducts.length > 0) {
        seedCacheOnly(localProducts);
        await setLastSyncCount(localProducts.length);
        await setLastError(`Server niet bereikbaar (${msg}) — lokaal bestand geladen`);
        await addTechLog(
          "INFO",
          `Lokale backup geladen: ${localProducts.length} artikelen`
        );
        return {
          success: false,
          count: localProducts.length,
          warnings: [],
          error: `Server niet bereikbaar — lokale backup gebruikt`,
        };
      }
    } catch {
      // lokaal bestand ook niet beschikbaar, geef originele fout terug
    }

    return { success: false, count: 0, error: msg };
  }
}
