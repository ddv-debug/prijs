import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import * as Network from "expo-network";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import colors from "@/constants/colors";
import { useApp } from "@/context/AppContext";
import {
  TechLogEntry,
  clearTechLog,
  getArticleCount,
  getTechLog,
} from "@/services/database";
import { disableImmersiveMode, enableImmersiveMode } from "@/services/kioskMode";
import {
  DEFAULT_RETURN_TIMER,
  DEFAULT_SERVER_URL,
  getKeepAwake,
  getKioskMode,
  getLastError,
  getLastSyncAttempt,
  getLastSyncCount,
  getLastSyncTime,
  getPin,
  getReturnTimer,
  getServerUrl,
  setKeepAwake,
  setKioskMode,
  setPin,
  setReturnTimer,
  setServerUrl,
} from "@/services/settings";

const C = colors.light;

function formatDateTime(iso: string | null): string {
  if (!iso) return "Nooit";
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("nl-NL", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return iso;
  }
}

function KioskStep({ n, text }: { n: number; text: string }) {
  return (
    <View style={styles.kioskStep}>
      <View style={styles.kioskStepNum}>
        <Text style={styles.kioskStepNumText}>{n}</Text>
      </View>
      <Text style={styles.kioskStepText}>{text}</Text>
    </View>
  );
}

function SectionHeader({ title }: { title: string }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value}</Text>
    </View>
  );
}

export default function AdminScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isSyncing, triggerSync, setReturnTimerValue } = useApp();

  const [serverUrl, setServerUrlState] = useState(DEFAULT_SERVER_URL);
  const [articleCount, setArticleCount] = useState(0);
  const [lastSyncTime, setLastSyncTimeState] = useState<string | null>(null);
  const [lastSyncAttempt, setLastSyncAttemptState] = useState<string | null>(null);
  const [lastSyncCount, setLastSyncCountState] = useState(0);
  const [lastError, setLastErrorState] = useState<string | null>(null);
  const [isConnected, setIsConnected] = useState(true);
  const [returnTimerStr, setReturnTimerStr] = useState(
    String(DEFAULT_RETURN_TIMER)
  );
  const [keepAwake, setKeepAwakeState] = useState(false);
  const [kioskMode, setKioskModeState] = useState(false);
  const [scannerTestValue, setScannerTestValue] = useState("");
  const [techLog, setTechLog] = useState<TechLogEntry[]>([]);
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [pinMessage, setPinMessage] = useState<{
    text: string;
    ok: boolean;
  } | null>(null);

  const scannerTestRef = useRef<TextInput>(null);

  const loadData = useCallback(async () => {
    const [url, count, syncTime, syncAttempt, syncCount, error, ka, km, timer, net, log] =
      await Promise.all([
        getServerUrl(),
        getArticleCount(),
        getLastSyncTime(),
        getLastSyncAttempt(),
        getLastSyncCount(),
        getLastError(),
        getKeepAwake(),
        getKioskMode(),
        getReturnTimer(),
        Network.getNetworkStateAsync(),
        getTechLog(),
      ]);

    setServerUrlState(url);
    setArticleCount(count);
    setLastSyncTimeState(syncTime);
    setLastSyncAttemptState(syncAttempt);
    setLastSyncCountState(syncCount);
    setLastErrorState(error);
    setKeepAwakeState(ka);
    setKioskModeState(km);
    setReturnTimerStr(String(timer));
    setIsConnected(net.isConnected ?? false);
    setTechLog(log);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSaveUrl = useCallback(async () => {
    await setServerUrl(serverUrl.trim());
    Alert.alert("Opgeslagen", "Server URL is opgeslagen.");
  }, [serverUrl]);

  const handleSync = useCallback(async () => {
    await triggerSync();
    await loadData();
  }, [triggerSync, loadData]);

  const handleSaveTimer = useCallback(async () => {
    const val = parseInt(returnTimerStr, 10);
    if (isNaN(val) || val < 3 || val > 300) {
      Alert.alert("Fout", "Voer een getal in tussen 3 en 300 seconden.");
      return;
    }
    await setReturnTimer(val);
    setReturnTimerValue(val);
    Alert.alert("Opgeslagen", `Terugkeertijd ingesteld op ${val} seconden.`);
  }, [returnTimerStr, setReturnTimerValue]);

  const handleToggleKeepAwake = useCallback(
    async (val: boolean) => {
      setKeepAwakeState(val);
      await setKeepAwake(val);
      if (val) {
        await activateKeepAwakeAsync();
      } else {
        deactivateKeepAwake();
      }
    },
    []
  );

  const handleToggleKioskMode = useCallback(async (val: boolean) => {
    setKioskModeState(val);
    await setKioskMode(val);
    if (val) {
      await enableImmersiveMode();
    } else {
      await disableImmersiveMode();
    }
  }, []);

  const handleClearLog = useCallback(async () => {
    Alert.alert(
      "Logboek wissen",
      "Weet u zeker dat u het logboek wilt wissen?",
      [
        { text: "Annuleren", style: "cancel" },
        {
          text: "Wissen",
          style: "destructive",
          onPress: async () => {
            await clearTechLog();
            setTechLog([]);
          },
        },
      ]
    );
  }, []);

  const handleChangePin = useCallback(async () => {
    const currentPin = await getPin();
    if (oldPin !== currentPin) {
      setPinMessage({ text: "Huidige pincode is onjuist.", ok: false });
      return;
    }
    if (newPin.length < 4) {
      setPinMessage({ text: "Nieuwe pincode moet minimaal 4 cijfers bevatten.", ok: false });
      return;
    }
    if (newPin !== confirmPin) {
      setPinMessage({ text: "Pincodes komen niet overeen.", ok: false });
      return;
    }
    await setPin(newPin);
    setPinMessage({ text: "Pincode succesvol gewijzigd.", ok: true });
    setOldPin("");
    setNewPin("");
    setConfirmPin("");
  }, [oldPin, newPin, confirmPin]);

  const topPad = Platform.OS === "web" ? Math.max(insets.top, 67) : insets.top;
  const botPad = Platform.OS === "web" ? 34 : insets.bottom;

  const isDataOld =
    lastSyncTime != null &&
    Date.now() - new Date(lastSyncTime).getTime() > 48 * 60 * 60 * 1000;

  return (
    <View style={[styles.container, { paddingBottom: botPad }]}>
      {/* Header */}
      <View style={[styles.header, { paddingTop: topPad + 12 }]}>
        <Pressable onPress={() => router.back()} style={styles.backButton} hitSlop={12}>
          <Feather name="arrow-left" size={22} color="#FFFFFF" />
        </Pressable>
        <Text style={styles.headerTitle}>Beheermenu</Text>
        {isSyncing && (
          <ActivityIndicator color="#FFFFFF" size="small" style={styles.syncIndicator} />
        )}
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >

        {/* Google Drive Synchronisatie */}
        <SectionHeader title="Google Drive synchronisatie" />
        <View style={styles.card}>
          <View style={styles.driveStatusRow}>
            <View style={styles.driveStatusDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.driveStatusTitle}>Automatisch verbonden</Text>
              <Text style={styles.driveStatusSub}>
                Prijzen worden elke dag opgehaald via Google Drive.
                De tablet synchroniseert automatisch bij opstarten en elk kwartier.
              </Text>
            </View>
          </View>
        </View>

        {/* Synchronisatie */}
        <SectionHeader title="Synchronisatie" />
        <View style={styles.card}>
          <InfoRow
            label="Laatste succesvolle sync"
            value={
              isDataOld
                ? `⚠ ${formatDateTime(lastSyncTime)} (ouder dan 48 uur)`
                : formatDateTime(lastSyncTime)
            }
          />
          <InfoRow
            label="Laatste synchronisatiepoging"
            value={formatDateTime(lastSyncAttempt)}
          />
          <InfoRow
            label="Artikelen in database"
            value={`${lastSyncCount.toLocaleString("nl-NL")} artikelen`}
          />
          <InfoRow
            label="Lokale database (huidig)"
            value={`${articleCount.toLocaleString("nl-NL")} artikelen`}
          />
          <InfoRow
            label="Internetverbinding"
            value={isConnected ? "✓ Verbonden" : "✗ Geen verbinding"}
          />
          {lastError && (
            <View style={styles.errorBox}>
              <Text style={styles.errorLabel}>Laatste foutmelding:</Text>
              <Text style={styles.errorText}>{lastError}</Text>
            </View>
          )}
          <Pressable
            onPress={handleSync}
            style={[styles.btnPrimary, isSyncing && styles.btnDisabled]}
            disabled={isSyncing}
          >
            {isSyncing ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Feather name="refresh-cw" size={16} color="#FFF" />
            )}
            <Text style={styles.btnPrimaryText}>
              {isSyncing ? "Bezig..." : "Nu synchroniseren"}
            </Text>
          </Pressable>
        </View>

        {/* Barcodescanner Test */}
        <SectionHeader title="Barcodescanner test" />
        <View style={styles.card}>
          <Text style={styles.label}>
            Scan een barcode. De scanner invoer wordt hier zichtbaar.
          </Text>
          <TextInput
            ref={scannerTestRef}
            value={scannerTestValue}
            onChangeText={setScannerTestValue}
            style={[styles.textInput, styles.textInputMono]}
            placeholder="Wacht op scan..."
            placeholderTextColor={C.mutedForeground}
            autoCapitalize="none"
            autoCorrect={false}
            blurOnSubmit={false}
            onSubmitEditing={() => {
              setTimeout(() => scannerTestRef.current?.focus(), 50);
            }}
          />
          {scannerTestValue.length > 0 && (
            <Pressable
              onPress={() => setScannerTestValue("")}
              style={styles.btnSecondary}
            >
              <Text style={styles.btnSecondaryText}>Wissen</Text>
            </Pressable>
          )}
        </View>

        {/* Weergave */}
        <SectionHeader title="Weergave instellingen" />
        <View style={styles.card}>
          <Text style={styles.label}>Terugkeertijd naar beginscherm (seconden)</Text>
          <View style={styles.timerRow}>
            <TextInput
              value={returnTimerStr}
              onChangeText={setReturnTimerStr}
              style={[styles.textInput, styles.textInputSmall]}
              keyboardType="number-pad"
              maxLength={3}
              returnKeyType="done"
            />
            <Pressable onPress={handleSaveTimer} style={styles.btnPrimary}>
              <Text style={styles.btnPrimaryText}>Opslaan</Text>
            </Pressable>
          </View>
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Scherm altijd aan</Text>
              <Text style={styles.switchSub}>
                Voorkomt dat het scherm automatisch dimmen
              </Text>
            </View>
            <Switch
              value={keepAwake}
              onValueChange={handleToggleKeepAwake}
              trackColor={{ false: C.border, true: C.primary }}
              thumbColor="#FFFFFF"
            />
          </View>
        </View>

        {/* Kioskmodus */}
        <SectionHeader title="Kioskmodus" />
        <View style={styles.card}>
          {/* Immersive mode toggle */}
          <View style={styles.switchRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.switchLabel}>Volledig scherm (immersive)</Text>
              <Text style={styles.switchSub}>
                Verbergt de statusbalk en navigatiebalk. Wordt ook ingeschakeld bij opstarten.
              </Text>
            </View>
            <Switch
              value={kioskMode}
              onValueChange={handleToggleKioskMode}
              trackColor={{ false: C.border, true: C.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          {kioskMode && (
            <View style={styles.kioskActiveBox}>
              <Feather name="shield" size={14} color="#065F46" />
              <Text style={styles.kioskActiveText}>
                Kioskmodus actief — navigatiebalk en statusbalk zijn verborgen
              </Text>
            </View>
          )}

          {/* Screen pinning instructions */}
          <View style={styles.kioskDivider} />
          <Text style={styles.kioskStepTitle}>Stap 2: Scherm vastzetten (aanbevolen)</Text>
          <Text style={styles.kioskStepSub}>
            Voorkomt dat klanten de app verlaten via de home-knop. Doe dit na het inschakelen van kioskmodus:
          </Text>
          <View style={styles.kioskSteps}>
            <KioskStep n={1} text="Druk op de vierkante Overzicht-knop (recents)" />
            <KioskStep n={2} text="Houd het app-icoontje boven de kaart ingedrukt" />
            <KioskStep n={3} text='Tik op "Vastzetten" of "Pin"' />
            <KioskStep n={4} text="Bevestig — de app is nu vergrendeld" />
          </View>
          <View style={styles.infoBox}>
            <Feather name="info" size={14} color={C.primary} />
            <Text style={styles.infoBoxText}>
              Losgemaakt via: houd tegelijk Terug + Overzicht ingedrukt (of via Instellingen → Beveiliging → Scherm vastzetten).
            </Text>
          </View>
        </View>

        {/* Beveiliging */}
        <SectionHeader title="Beveiliging — pincode wijzigen" />
        <View style={styles.card}>
          <Text style={styles.label}>Huidige pincode</Text>
          <TextInput
            value={oldPin}
            onChangeText={(t) => { setOldPin(t); setPinMessage(null); }}
            style={styles.textInput}
            secureTextEntry
            keyboardType="number-pad"
            maxLength={8}
            placeholder="••••"
            placeholderTextColor={C.mutedForeground}
            returnKeyType="next"
          />
          <Text style={styles.label}>Nieuwe pincode</Text>
          <TextInput
            value={newPin}
            onChangeText={(t) => { setNewPin(t); setPinMessage(null); }}
            style={styles.textInput}
            secureTextEntry
            keyboardType="number-pad"
            maxLength={8}
            placeholder="••••"
            placeholderTextColor={C.mutedForeground}
            returnKeyType="next"
          />
          <Text style={styles.label}>Bevestig nieuwe pincode</Text>
          <TextInput
            value={confirmPin}
            onChangeText={(t) => { setConfirmPin(t); setPinMessage(null); }}
            style={styles.textInput}
            secureTextEntry
            keyboardType="number-pad"
            maxLength={8}
            placeholder="••••"
            placeholderTextColor={C.mutedForeground}
            returnKeyType="done"
            onSubmitEditing={handleChangePin}
          />
          {pinMessage && (
            <Text
              style={[
                styles.pinMsg,
                pinMessage.ok ? styles.pinMsgOk : styles.pinMsgError,
              ]}
            >
              {pinMessage.text}
            </Text>
          )}
          <Pressable onPress={handleChangePin} style={styles.btnPrimary}>
            <Feather name="lock" size={16} color="#FFF" />
            <Text style={styles.btnPrimaryText}>Pincode wijzigen</Text>
          </Pressable>
        </View>

        {/* Technisch Logboek */}
        <SectionHeader title="Technisch logboek" />
        <View style={styles.card}>
          <View style={styles.logHeaderRow}>
            <Text style={styles.logCount}>{techLog.length} regels</Text>
            <Pressable onPress={handleClearLog} style={styles.btnDanger}>
              <Feather name="trash-2" size={14} color="#FFF" />
              <Text style={styles.btnDangerText}>Logboek wissen</Text>
            </Pressable>
          </View>
          {techLog.length === 0 ? (
            <Text style={styles.emptyLog}>Geen logregels beschikbaar.</Text>
          ) : (
            <View style={styles.logContainer}>
              {techLog.slice(0, 50).map((entry) => (
                <View key={entry.id} style={styles.logRow}>
                  <Text style={[styles.logTypeBase, { color: logTypeColor[entry.type] ?? "#374151", backgroundColor: logTypeBg[entry.type] ?? "#F3F4F6" }]}>{entry.type}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.logTime}>
                      {formatDateTime(entry.timestamp)}
                    </Text>
                    <Text style={styles.logMsg} numberOfLines={2}>
                      {entry.message}
                    </Text>
                  </View>
                </View>
              ))}
              {techLog.length > 50 && (
                <Text style={styles.logMore}>
                  + {techLog.length - 50} oudere regels (max. 1000 bewaard)
                </Text>
              )}
            </View>
          )}
        </View>

        {/* Terug */}
        <Pressable
          onPress={() => router.back()}
          style={styles.btnBack}
        >
          <Feather name="arrow-left" size={18} color={C.primary} />
          <Text style={styles.btnBackText}>Terug naar prijszuil</Text>
        </Pressable>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const logTypeBg: Record<string, string> = {
  SYNC: "#D1FAE5",
  ERROR: "#FEE2E2",
  SCAN: "#DBEAFE",
  INFO: "#F3F4F6",
};

const logTypeColor: Record<string, string> = {
  SYNC: "#065F46",
  ERROR: "#991B1B",
  SCAN: "#1E40AF",
  INFO: "#374151",
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  header: {
    backgroundColor: C.headerBg,
    paddingHorizontal: 20,
    paddingBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    elevation: 4,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  backButton: {
    padding: 4,
  },
  headerTitle: {
    color: "#FFF",
    fontSize: 18,
    fontFamily: "Inter_600SemiBold",
    flex: 1,
  },
  syncIndicator: { marginLeft: "auto" },

  scroll: { flex: 1 },
  scrollContent: { padding: 16, gap: 0 },

  sectionHeader: {
    marginTop: 20,
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  sectionTitle: {
    fontSize: 12,
    fontFamily: "Inter_600SemiBold",
    color: C.mutedForeground,
    textTransform: "uppercase",
    letterSpacing: 1,
  },

  card: {
    backgroundColor: C.card,
    borderRadius: colors.radius,
    padding: 16,
    gap: 10,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },

  label: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: C.foreground,
    marginBottom: -4,
  },
  textInput: {
    borderWidth: 1.5,
    borderColor: C.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    color: C.foreground,
    backgroundColor: C.input,
  },
  textInputMono: {
    fontFamily: "Inter_600SemiBold",
    letterSpacing: 1,
  },
  textInputSmall: {
    width: 100,
  },

  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: 8,
  },
  infoLabel: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    flex: 1,
  },
  infoValue: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: C.foreground,
    textAlign: "right",
    flex: 1,
  },

  errorBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 8,
    padding: 10,
    borderLeftWidth: 3,
    borderLeftColor: C.destructive,
  },
  errorLabel: {
    fontSize: 11,
    fontFamily: "Inter_600SemiBold",
    color: C.destructive,
    marginBottom: 2,
  },
  errorText: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: "#7F1D1D",
  },

  infoBox: {
    flexDirection: "row",
    gap: 8,
    backgroundColor: "#EFF6FF",
    padding: 12,
    borderRadius: 8,
    alignItems: "flex-start",
  },
  infoBoxText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: "#1E40AF",
    lineHeight: 20,
  },

  timerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 4,
  },
  switchLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.foreground,
  },
  switchSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    marginTop: 1,
  },

  kioskActiveBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "#D1FAE5",
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  kioskActiveText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
    color: "#065F46",
    flex: 1,
  },
  kioskDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 4,
  },
  kioskStepTitle: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: C.foreground,
  },
  kioskStepSub: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    lineHeight: 18,
    marginTop: -4,
  },
  kioskSteps: {
    gap: 6,
  },
  kioskStep: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
  },
  kioskStepNum: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: C.primary,
    justifyContent: "center",
    alignItems: "center",
    marginTop: 1,
  },
  kioskStepNumText: {
    fontSize: 11,
    fontFamily: "Inter_700Bold",
    color: "#FFF",
  },
  kioskStepText: {
    flex: 1,
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.foreground,
    lineHeight: 20,
  },

  pinMsg: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    marginTop: -4,
  },
  pinMsgOk: { color: C.accent },
  pinMsgError: { color: C.destructive },

  logHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  logCount: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
  },
  logContainer: { gap: 6 },
  logRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    padding: 8,
    backgroundColor: C.background,
    borderRadius: 6,
  },
  logTypeBase: {
    fontSize: 10,
    fontFamily: "Inter_600SemiBold",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: "hidden" as const,
    marginTop: 2,
    minWidth: 44,
    textAlign: "center" as const,
  },
  logTime: {
    fontSize: 11,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
  },
  logMsg: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.foreground,
    lineHeight: 18,
  },
  logMore: {
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
    paddingTop: 4,
  },
  emptyLog: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
    padding: 12,
  },

  btnPrimary: {
    backgroundColor: C.primary,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  btnPrimaryText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  btnSecondary: {
    backgroundColor: C.secondary,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: "center",
  },
  btnSecondaryText: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: C.secondaryForeground,
  },
  btnDanger: {
    backgroundColor: C.destructive,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  btnDangerText: {
    fontSize: 13,
    fontFamily: "Inter_600SemiBold",
    color: "#FFF",
  },
  btnDisabled: {
    opacity: 0.6,
  },
  driveStatusRow: {
    flexDirection: "row" as const,
    alignItems: "flex-start" as const,
    gap: 12,
  },
  driveStatusDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: "#22c55e",
    marginTop: 3,
  },
  driveStatusTitle: {
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
    color: C.foreground,
    marginBottom: 4,
  },
  driveStatusSub: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    lineHeight: 20,
  },
  btnBack: {
    marginTop: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: C.primary,
  },
  btnBackText: {
    fontSize: 16,
    fontFamily: "Inter_600SemiBold",
    color: C.primary,
  },
});
