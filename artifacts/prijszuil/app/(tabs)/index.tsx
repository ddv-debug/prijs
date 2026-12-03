import { Feather } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/context/AppContext";
import { findProduct, addTechLog, Product } from "@/services/database";
import { getPin } from "@/services/settings";
import colors from "@/constants/colors";

const C = colors.light;

function formatPrice(prijs: number): string {
  return `€ ${prijs.toFixed(2).replace(".", ",")}`;
}

export default function KioskScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { screenState, foundProduct, notFoundBarcode, isSyncing, onProductScanned } = useApp();

  const [buffer, setBuffer] = useState("");
  const [showPinDialog, setShowPinDialog] = useState(false);
  const [pinInput, setPinInput] = useState("");
  const [pinError, setPinError] = useState(false);
  const [manualEan, setManualEan] = useState("");

  const inputRef = useRef<TextInput>(null);
  const pinInputRef = useRef<TextInput>(null);
  const manualInputRef = useRef<TextInput>(null);
  const bufferClearRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapCountRef = useRef(0);
  const tapTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isProcessingRef = useRef(false);

  const focusInput = useCallback(() => {
    if (!showPinDialog) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [showPinDialog]);

  useEffect(() => {
    if (!showPinDialog) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [showPinDialog]);

  const processBarcode = useCallback(
    async (raw: string) => {
      if (isProcessingRef.current) return;
      const barcode = raw.replace(/[\s\r\n]/g, "").trim();
      if (barcode.length === 0) return;

      isProcessingRef.current = true;
      try {
        const product = findProduct(barcode);
        await addTechLog(
          "SCAN",
          product
            ? `Gevonden: ${barcode} → ${product.omschrijving}`
            : `Niet gevonden: ${barcode}`
        );
        onProductScanned(product, barcode);
      } finally {
        isProcessingRef.current = false;
      }
    },
    [onProductScanned]
  );

  const handleChangeText = useCallback(
    (text: string) => {
      setBuffer(text);
      if (bufferClearRef.current) clearTimeout(bufferClearRef.current);
      bufferClearRef.current = setTimeout(() => {
        setBuffer("");
      }, 1000);
    },
    []
  );

  const handleSubmit = useCallback(() => {
    if (bufferClearRef.current) clearTimeout(bufferClearRef.current);
    const current = buffer;
    setBuffer("");
    setTimeout(() => inputRef.current?.focus(), 50);
    if (current.trim().length > 0) {
      processBarcode(current);
    }
  }, [buffer, processBarcode]);

  const handleManualSubmit = useCallback(() => {
    const ean = manualEan.trim();
    setManualEan("");
    setTimeout(() => inputRef.current?.focus(), 50);
    if (ean.length > 0) {
      processBarcode(ean);
    }
  }, [manualEan, processBarcode]);

  const handleLogoTap = useCallback(() => {
    tapCountRef.current += 1;
    if (tapTimeoutRef.current) clearTimeout(tapTimeoutRef.current);

    if (tapCountRef.current >= 5) {
      tapCountRef.current = 0;
      setPinInput("");
      setPinError(false);
      setShowPinDialog(true);
    } else {
      tapTimeoutRef.current = setTimeout(() => {
        tapCountRef.current = 0;
      }, 3000);
    }
  }, []);

  const handlePinSubmit = useCallback(async () => {
    const savedPin = await getPin();
    if (pinInput === savedPin) {
      setShowPinDialog(false);
      setPinInput("");
      setPinError(false);
      router.push("/admin");
    } else {
      setPinError(true);
      setPinInput("");
    }
  }, [pinInput, router]);

  const handlePinCancel = useCallback(() => {
    setShowPinDialog(false);
    setPinInput("");
    setPinError(false);
  }, []);

  const topPad =
    Platform.OS === "web"
      ? Math.max(insets.top, 67)
      : insets.top;
  const botPad =
    Platform.OS === "web" ? 34 : insets.bottom;

  return (
    <View style={[styles.container, { paddingBottom: botPad }]}>
      {/* Hidden scanner input - always active */}
      <TextInput
        ref={inputRef}
        value={buffer}
        onChangeText={handleChangeText}
        onSubmitEditing={handleSubmit}
        onBlur={focusInput}
        blurOnSubmit={false}
        showSoftInputOnFocus={false}
        autoFocus
        style={styles.hiddenInput}
        autoCorrect={false}
        autoCapitalize="none"
        caretHidden
      />

      {/* Header */}
      <Pressable
        onPress={handleLogoTap}
        style={[styles.header, { paddingTop: topPad + 12 }]}
      >
        <Feather name="tag" size={28} color="#FFFFFF" style={styles.logoIcon} />
        <View>
          <Text style={styles.headerCompany}>YPE KRAMER</Text>
          <Text style={styles.headerSub}>Prijszuil</Text>
        </View>
        {isSyncing && (
          <ActivityIndicator
            color="#FFFFFF"
            size="small"
            style={styles.syncIndicator}
          />
        )}
      </Pressable>

      {/* Body */}
      <View style={styles.body}>
        {screenState === "idle" && <IdleScreen />}
        {screenState === "found" && foundProduct && (
          <FoundScreen product={foundProduct} />
        )}
        {screenState === "notfound" && (
          <NotFoundScreen barcode={notFoundBarcode} />
        )}
      </View>

      {/* Manual EAN input bar */}
      <View style={[styles.manualBar, { paddingBottom: Math.max(botPad, 12) }]}>
        <TextInput
          ref={manualInputRef}
          value={manualEan}
          onChangeText={setManualEan}
          onSubmitEditing={handleManualSubmit}
          onFocus={() => {
            if (bufferClearRef.current) clearTimeout(bufferClearRef.current);
          }}
          onBlur={() => setTimeout(() => inputRef.current?.focus(), 100)}
          placeholder="EAN handmatig invoeren…"
          placeholderTextColor={C.mutedForeground}
          keyboardType="number-pad"
          returnKeyType="search"
          blurOnSubmit={false}
          style={styles.manualInput}
          autoCorrect={false}
          autoCapitalize="none"
        />
        <Pressable
          onPress={handleManualSubmit}
          style={({ pressed }) => [
            styles.manualBtn,
            pressed && styles.manualBtnPressed,
          ]}
        >
          <Feather name="search" size={18} color="#FFFFFF" />
        </Pressable>
      </View>

      {/* PIN Dialog */}
      <Modal
        visible={showPinDialog}
        transparent
        animationType="fade"
        onRequestClose={handlePinCancel}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Beheermenu</Text>
            <Text style={styles.modalSub}>Voer de pincode in</Text>
            <TextInput
              ref={pinInputRef}
              value={pinInput}
              onChangeText={(t) => {
                setPinInput(t);
                setPinError(false);
              }}
              onSubmitEditing={handlePinSubmit}
              keyboardType="number-pad"
              secureTextEntry
              maxLength={8}
              style={[styles.pinInput, pinError && styles.pinInputError]}
              autoFocus
              placeholder="• • • •"
              placeholderTextColor={C.mutedForeground}
            />
            {pinError && (
              <Text style={styles.pinErrorText}>Pincode onjuist</Text>
            )}
            <View style={styles.modalButtons}>
              <Pressable
                onPress={handlePinCancel}
                style={[styles.modalBtn, styles.modalBtnSecondary]}
              >
                <Text style={styles.modalBtnSecondaryText}>Annuleren</Text>
              </Pressable>
              <Pressable
                onPress={handlePinSubmit}
                style={[styles.modalBtn, styles.modalBtnPrimary]}
              >
                <Text style={styles.modalBtnPrimaryText}>Inloggen</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function IdleScreen() {
  return (
    <View style={styles.idleContainer}>
      <View style={styles.scanIconWrapper}>
        <Feather name="maximize" size={80} color={C.primary} />
        <View style={styles.scanIconInner}>
          <Feather name="bar-chart-2" size={36} color={C.primary} />
        </View>
      </View>
      <Text style={styles.idleTitle}>SCAN EEN ARTIKEL</Text>
      <Text style={styles.idleSub}>
        Houd de barcode voor de scanner om de actuele prijs te bekijken
      </Text>
    </View>
  );
}

function FoundScreen({ product }: { product: Product }) {
  return (
    <View style={styles.resultContainer}>
      <View style={styles.resultCard}>
        <View style={styles.foundBadge}>
          <Feather name="check-circle" size={18} color={C.accent} />
          <Text style={styles.foundBadgeText}>Artikel gevonden</Text>
        </View>

        <Text style={styles.productName} numberOfLines={3} adjustsFontSizeToFit>
          {product.omschrijving}
        </Text>

        <View style={styles.priceBlock}>
          <Text style={styles.productPrice}>
            {formatPrice(product.prijs_incl)}
          </Text>
          <Text style={styles.priceBtwLabel}>incl. BTW</Text>
        </View>

        <View style={styles.priceExclRow}>
          <Text style={styles.priceExclLabel}>Excl. BTW:</Text>
          <Text style={styles.priceExclValue}>{formatPrice(product.prijs_excl)}</Text>
        </View>

        <View style={styles.separator} />

        <Text style={styles.productArticle}>
          Artikelnummer: {product.artikelnummer}
        </Text>
      </View>

      <View style={styles.nextScanBanner}>
        <Feather name="bar-chart-2" size={20} color={C.mutedForeground} />
        <Text style={styles.nextScanText}>Scan het volgende artikel</Text>
      </View>
    </View>
  );
}

function NotFoundScreen({ barcode }: { barcode: string }) {
  return (
    <View style={styles.resultContainer}>
      <View style={[styles.resultCard, styles.notFoundCard]}>
        <View style={styles.notFoundIconRow}>
          <Feather name="alert-circle" size={48} color={C.destructive} />
        </View>
        <Text style={styles.notFoundTitle}>ARTIKEL NIET GEVONDEN</Text>
        <Text style={styles.notFoundSub}>
          Deze barcode staat niet in het actuele prijsbestand.
        </Text>
        <View style={styles.barcodeBox}>
          <Text style={styles.barcodeLabel}>Barcode:</Text>
          <Text style={styles.barcodeValue}>{barcode}</Text>
        </View>
        <Text style={styles.notFoundFooter}>
          Scan een ander artikel of vraag een medewerker om hulp.
        </Text>
      </View>

      <View style={styles.nextScanBanner}>
        <Feather name="bar-chart-2" size={20} color={C.mutedForeground} />
        <Text style={styles.nextScanText}>Scan het volgende artikel</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },
  hiddenInput: {
    position: "absolute",
    opacity: 0,
    height: 0,
    width: 0,
  },
  header: {
    backgroundColor: C.headerBg,
    paddingHorizontal: 28,
    paddingBottom: 18,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  logoIcon: {
    opacity: 0.9,
  },
  headerCompany: {
    color: "#FFFFFF",
    fontSize: 22,
    fontFamily: "Inter_700Bold",
    letterSpacing: 3,
  },
  headerSub: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 12,
    fontFamily: "Inter_400Regular",
    letterSpacing: 1,
  },
  syncIndicator: {
    marginLeft: "auto",
  },
  body: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },

  // Idle screen
  idleContainer: {
    alignItems: "center",
    gap: 24,
    paddingHorizontal: 32,
  },
  scanIconWrapper: {
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: C.secondary,
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  scanIconInner: {
    position: "absolute",
  },
  idleTitle: {
    fontSize: 38,
    fontFamily: "Inter_700Bold",
    color: C.primary,
    textAlign: "center",
    letterSpacing: 2,
  },
  idleSub: {
    fontSize: 18,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
    lineHeight: 26,
  },

  // Result screens
  resultContainer: {
    width: "100%",
    maxWidth: 600,
    alignItems: "center",
    gap: 20,
  },
  resultCard: {
    backgroundColor: C.card,
    borderRadius: C.radius,
    padding: 32,
    width: "100%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 6,
    gap: 12,
  },
  foundBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  foundBadgeText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.accent,
  },
  productName: {
    fontSize: 36,
    fontFamily: "Inter_700Bold",
    color: C.primary,
    lineHeight: 44,
  },
  productPrice: {
    fontSize: 56,
    fontFamily: "Inter_700Bold",
    color: C.priceColor,
    letterSpacing: -1,
  },
  separator: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 4,
  },
  productArticle: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
  },

  // Price block
  priceBlock: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  priceBtwLabel: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.accent,
    marginBottom: 10,
  },
  priceExclRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: -4,
  },
  priceExclLabel: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
  },
  priceExclValue: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.foreground,
  },

  // Not found card
  notFoundCard: {
    alignItems: "center",
  },
  notFoundIconRow: {
    marginBottom: 4,
  },
  notFoundTitle: {
    fontSize: 28,
    fontFamily: "Inter_700Bold",
    color: C.destructive,
    textAlign: "center",
    letterSpacing: 1,
  },
  notFoundSub: {
    fontSize: 16,
    fontFamily: "Inter_400Regular",
    color: C.foreground,
    textAlign: "center",
    lineHeight: 24,
  },
  barcodeBox: {
    backgroundColor: C.surface,
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 20,
    alignItems: "center",
    width: "100%",
  },
  barcodeLabel: {
    fontSize: 12,
    fontFamily: "Inter_500Medium",
    color: C.mutedForeground,
  },
  barcodeValue: {
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    color: C.foreground,
    letterSpacing: 2,
    marginTop: 2,
  },
  notFoundFooter: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    textAlign: "center",
  },

  // Next scan banner
  nextScanBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: C.muted,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 40,
  },
  nextScanText: {
    fontSize: 14,
    fontFamily: "Inter_500Medium",
    color: C.mutedForeground,
  },

  // Manual EAN bar
  manualBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingTop: 10,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
  },
  manualInput: {
    flex: 1,
    height: 40,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.foreground,
    backgroundColor: C.card,
  },
  manualBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: C.primary,
    justifyContent: "center",
    alignItems: "center",
  },
  manualBtnPressed: {
    opacity: 0.75,
  },

  // PIN modal
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  modalCard: {
    backgroundColor: C.card,
    borderRadius: C.radius,
    padding: 32,
    width: "100%",
    maxWidth: 360,
    gap: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 24,
    elevation: 12,
  },
  modalTitle: {
    fontSize: 20,
    fontFamily: "Inter_700Bold",
    color: C.primary,
  },
  modalSub: {
    fontSize: 14,
    fontFamily: "Inter_400Regular",
    color: C.mutedForeground,
    marginTop: -8,
  },
  pinInput: {
    borderWidth: 2,
    borderColor: C.border,
    borderRadius: 10,
    padding: 14,
    fontSize: 20,
    fontFamily: "Inter_600SemiBold",
    color: C.foreground,
    textAlign: "center",
    letterSpacing: 8,
  },
  pinInputError: {
    borderColor: C.destructive,
  },
  pinErrorText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    color: C.destructive,
    textAlign: "center",
    marginTop: -8,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 4,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 10,
    alignItems: "center",
  },
  modalBtnPrimary: {
    backgroundColor: C.primary,
  },
  modalBtnSecondary: {
    backgroundColor: C.secondary,
  },
  modalBtnPrimaryText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: C.primaryForeground,
  },
  modalBtnSecondaryText: {
    fontSize: 15,
    fontFamily: "Inter_600SemiBold",
    color: C.secondaryForeground,
  },
});
