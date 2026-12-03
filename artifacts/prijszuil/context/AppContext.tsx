import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { AppState, AppStateStatus } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Product, seedCacheOnly, restoreProducts } from "@/services/database";
import { syncProducts, SyncResult } from "@/services/csvSync";
import { getLocalProducts } from "@/services/localCsv";
import {
  getReturnTimer,
  getKeepAwake,
  getServerUrl,
  setServerUrl,
  getLastSyncTime,
  getLastError,
  DEFAULT_SERVER_URL,
  DEFAULT_RETURN_TIMER,
  LEGACY_PLACEHOLDER_URL,
} from "@/services/settings";

/** True als er vandaag al gesynchroniseerd is. */
async function syncedToday(): Promise<boolean> {
  const [last, lastError] = await Promise.all([getLastSyncTime(), getLastError()]);
  if (lastError) return false;
  if (!last) return false;
  const lastDate = new Date(last).toDateString();
  const today = new Date().toDateString();
  return lastDate === today;
}

/** Bereken hoeveel milliseconden het nog duurt tot 08:00 vandaag (of morgen als 08:00 al voorbij is). */
function msUntil0800(): number {
  const now = new Date();
  const next = new Date(now);
  next.setHours(8, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  return next.getTime() - now.getTime();
}

/** Bij de eerste keer opstarten: zet de URL naar de drive-sync endpoint als die nog niet goed staat. */
async function ensureDriveSyncUrl(): Promise<boolean> {
  const saved = await getServerUrl();
  const isOldReplitUrl =
    saved.includes(".replit.dev") && saved !== DEFAULT_SERVER_URL;
  if (!saved || saved === LEGACY_PLACEHOLDER_URL || isOldReplitUrl) {
    await setServerUrl(DEFAULT_SERVER_URL);
    return true;
  }
  return false;
}

type ScreenState = "idle" | "found" | "notfound";

interface AppContextValue {
  screenState: ScreenState;
  foundProduct: Product | null;
  notFoundBarcode: string;
  isSyncing: boolean;
  lastSyncResult: SyncResult | null;
  returnTimer: number;
  onProductScanned: (product: Product | null, barcode: string) => void;
  triggerSync: () => Promise<void>;
  setReturnTimerValue: (seconds: number) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [screenState, setScreenState] = useState<ScreenState>("idle");
  const [foundProduct, setFoundProduct] = useState<Product | null>(null);
  const [notFoundBarcode, setNotFoundBarcode] = useState("");
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null);
  const [returnTimer, setReturnTimer] = useState(DEFAULT_RETURN_TIMER);

  const idleTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncInFlightRef = useRef(false);

  const goIdle = useCallback(() => {
    setScreenState("idle");
    setFoundProduct(null);
    setNotFoundBarcode("");
  }, []);

  const resetIdleTimer = useCallback(
    (seconds: number) => {
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      idleTimeoutRef.current = setTimeout(() => {
        goIdle();
      }, seconds * 1000);
    },
    [goIdle]
  );

  const onProductScanned = useCallback(
    (product: Product | null, barcode: string) => {
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      if (product) {
        setFoundProduct(product);
        setScreenState("found");
      } else {
        setNotFoundBarcode(barcode);
        setScreenState("notfound");
      }
      resetIdleTimer(returnTimer);
    },
    [returnTimer, resetIdleTimer]
  );

  const triggerSync = useCallback(async () => {
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    setIsSyncing(true);
    try {
      await ensureDriveSyncUrl();
      const result = await syncProducts();
      setLastSyncResult(result);
    } catch (err) {
      setLastSyncResult({ success: false, count: 0, error: String(err) });
    } finally {
      syncInFlightRef.current = false;
      setIsSyncing(false);
    }
  }, []);

  const setReturnTimerValue = useCallback((seconds: number) => {
    setReturnTimer(seconds);
  }, []);

  useEffect(() => {
    // Pre-seed het geheugen meteen met gebundelde artikelen zodat de scanner
    // direct werkt, nog vóór de netwerksynk klaar is.
    try {
      const local = getLocalProducts() as Product[];
      if (local.length > 0) seedCacheOnly(local);
    } catch {
      // gebundeld bestand niet beschikbaar — geen probleem, sync haalt het op
    }

    const startup = (async () => {
      const urlChanged = await ensureDriveSyncUrl();
      let restored = false;
      try {
        restored = await restoreProducts();
      } catch (err) {
        console.warn("Opgeslagen prijzen laden mislukt", err);
      }
      const already = await syncedToday();
      if (urlChanged || !restored || !already) await triggerSync();
    })();
    startup.catch((err) => {
      setLastSyncResult({ success: false, count: 0, error: String(err) });
    });

    (async () => {
      const timer = await getReturnTimer();
      setReturnTimer(timer);
      const keepAwake = await getKeepAwake();
      if (keepAwake) {
        await activateKeepAwakeAsync();
      }
    })().catch(console.warn);

    // Plan de volgende dagelijkse sync om 08:00
    function schedule0800() {
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      syncTimerRef.current = setTimeout(() => {
        triggerSync();
        schedule0800(); // plan volgende dag opnieuw
      }, msUntil0800());
    }
    schedule0800();

    const subscription = AppState.addEventListener(
      "change",
      (state: AppStateStatus) => {
        if (state === "active") {
          // App komt op voorgrond: alleen sync als er vandaag nog niet gesynchroniseerd is
          startup.then(() => syncedToday()).then((already) => {
            if (!already) triggerSync();
          }).catch(console.warn);
        }
      }
    );

    return () => {
      if (idleTimeoutRef.current) clearTimeout(idleTimeoutRef.current);
      if (syncTimerRef.current) clearTimeout(syncTimerRef.current);
      subscription.remove();
      deactivateKeepAwake();
    };
  }, []);

  return (
    <AppContext.Provider
      value={{
        screenState,
        foundProduct,
        notFoundBarcode,
        isSyncing,
        lastSyncResult,
        returnTimer,
        onProductScanned,
        triggerSync,
        setReturnTimerValue,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}
