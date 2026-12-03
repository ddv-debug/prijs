# Prijszuil Ype Kramer

Een digitale prijszuil voor Android tablets. Klanten scannen een barcode met een USB of Bluetooth scanner en zien direct de omschrijving en verkoopprijs van het artikel.

---

## Inhoudsopgave

1. [Lokaal testen](#1-lokaal-testen)
2. [APK bouwen](#2-apk-bouwen)
3. [AAB bouwen](#3-aab-bouwen)
4. [App installeren op tablet](#4-app-installeren-op-tablet)
5. [USB scanner aansluiten](#5-usb-scanner-aansluiten)
6. [Bluetooth scanner koppelen](#6-bluetooth-scanner-koppelen)
7. [Scanner instellen voor Enter na scan](#7-scanner-instellen-voor-enter-na-scan)
8. [CSV bestand op server plaatsen](#8-csv-bestand-op-server-plaatsen)
9. [Server URL instellen](#9-server-url-instellen)
10. [Kioskmodus activeren](#10-kioskmodus-activeren)
11. [Automatisch starten](#11-automatisch-starten)
12. [App updaten](#12-app-updaten)
13. [Foutmeldingen controleren](#13-foutmeldingen-controleren)
14. [Reservekopie instellingen](#14-reservekopie-instellingen)

---

## 1. Lokaal testen

**Vereisten:**
- Node.js 18 of hoger
- pnpm (`npm install -g pnpm`)
- Expo Go app op Android tablet (via Google Play)

**Stappen:**

```bash
# Repository klonen of uitpakken
cd prijszuil

# Afhankelijkheden installeren
pnpm install

# Ontwikkelserver starten
pnpm run dev
```

Scan de QR-code met de Expo Go app op de tablet. De app wordt direct geladen.

---

## 2. APK bouwen

Een APK kunt u direct installeren op een tablet zonder Google Play.

**Vereisten:**
- EAS CLI: `npm install -g eas-cli`
- Expo account (gratis via expo.dev)

**Stappen:**

```bash
# Inloggen bij Expo
eas login

# EAS configureren (eerste keer)
eas build:configure

# APK bouwen (duurt 10-20 minuten)
eas build --platform android --profile preview
```

Na het bouwen ontvangt u een downloadlink voor de APK.

---

## 3. AAB bouwen

Een AAB (Android App Bundle) is vereist voor de Google Play Store.

```bash
# AAB bouwen voor Google Play
eas build --platform android --profile production
```

---

## 4. App installeren op tablet

**Via APK (aanbevolen voor kiosktablets):**

1. Kopieer de APK naar de tablet via USB of e-mail
2. Open **Instellingen → Beveiliging → Onbekende bronnen** en schakel dit in
3. Open de APK via de bestandsbeheerder
4. Volg de installatie-instructies

**Via ADB (voor ontwikkelaars):**

```bash
adb install prijszuil.apk
```

---

## 5. USB scanner aansluiten

1. Sluit de USB barcodescanner aan op de USB-poort van de tablet
2. Gebruik indien nodig een USB-A naar USB-C adapter
3. De scanner werkt als HID-toetsenbord — geen aparte driver nodig
4. Open de app en scan een barcode om te testen

---

## 6. Bluetooth scanner koppelen

1. Zet de Bluetooth scanner in koppelmodus (zie handleiding scanner)
2. Ga op de tablet naar **Instellingen → Bluetooth**
3. Selecteer de scanner uit de lijst
4. Na koppeling werkt de scanner automatisch als toetsenbord

---

## 7. Scanner instellen voor Enter na scan

De scanner moet na elke scan een Enter-teken sturen.

**Algemene instructie:**
1. Scan de configuratiecode "Add Enter Suffix" of "CR/LF Suffix" uit de handleiding van uw scanner
2. Of gebruik de configuratiesoftware van uw scanner

**Veelgebruikte scanners:**
- **Zebra/Motorola:** Scan de barcode "SUFEN" of "Add CR Suffix"
- **Honeywell:** Gebruik de Honeywell EasyDL software
- **Datalogic:** Scan de configuratiebarcode voor "CR Suffix"

Controleer in het **Beheermenu → Barcodescanner test** of de scanner correct een Enter verstuurt.

---

## 8. CSV bestand op server plaatsen

Het artikelbestand moet beschikbaar zijn via een HTTPS-URL.

**Bestandsformaat:**

```
barcode;artikelnummer;omschrijving;prijs
8712345678901;100001;REMSCHIJF VOORZIJDE;79.95
8712345678902;100002;OLIEFILTER;12.50
```

**Regels:**
- Eerste regel bevat kolomnamen (exact zoals hierboven)
- Scheidingsteken is een puntkomma (`;`)
- Prijs met punt als decimaalteken (`79.95`) — komma wordt ook geaccepteerd
- Barcodes worden als tekst opgeslagen (voorloopnullen blijven behouden)
- Lege regels worden genegeerd

**Voorbeeld configuratie (Apache/Nginx):**

Zorg dat het bestand bereikbaar is via HTTPS, bijvoorbeeld:
```
https://uwbedrijf.nl/prijslijst/products.csv
```

---

## 9. Server URL instellen

1. Open de app op de tablet
2. Tik **5 keer snel op het logo** bovenaan
3. Voer de pincode in (standaard: `1234`)
4. Ga naar **Server instellingen**
5. Voer de HTTPS-URL in van uw CSV bestand
6. Druk op **Opslaan**
7. Druk op **Nu synchroniseren** om de artikelen direct te laden

---

## 10. Kioskmodus activeren

Er zijn twee opties voor kioskmodus:

### Optie A: Eenvoudige schermvastzetmodus (ingebouwd Android)

1. Ga op de tablet naar **Instellingen → Beveiliging → Scherm vastzetten**
2. Schakel scherm vastzetten in
3. Open de Prijszuil app
4. Houd de **Recente apps** knop ingedrukt
5. Tik op het slotpictogram bij de app
6. De app is nu vastgezet — klanten kunnen niet wisselen

**Verlaten:** Houd tegelijkertijd **Terug** en **Recente apps** ingedrukt.

### Optie B: Volledige beheerde kioskmodus (Android Enterprise)

Voor volledige lockdown (geen statusbalk, geen systeemknoppen) is Android Enterprise vereist:

1. Schrijf de tablet in via een MDM-systeem (bijv. VMware Workspace ONE, Microsoft Intune, Mosyle)
2. Configureer de tablet als **Dedicated Device**
3. Stel de Prijszuil app in als enige toegestane app (Lock Task Mode)
4. De tablet start automatisch op met alleen de Prijszuil app

**Via ADB (voor technisch personeel):**

```bash
# Stel de app in als device owner (vereist fabrieksreset)
adb shell dpm set-device-owner com.yourcompany.prijszuil/.AdminReceiver

# Start Lock Task Mode
adb shell am start -n com.yourcompany.prijszuil/.MainActivity --ez lock_task true
```

---

## 11. Automatisch starten

**Na herstart van tablet:**

Stel in het beheermenu **Scherm altijd aan** in. Voor automatisch opstarten na herstart:

1. Ga op de tablet naar **Instellingen → Apps → Prijszuil**
2. Zoek naar een optie "Automatisch starten" of "Autostart"
3. Schakel dit in (beschikbaar op Samsung, Xiaomi, Huawei tablets)

Bij Android Enterprise (beheerde tablets) stelt u de automatische start in via het MDM-systeem.

---

## 12. App updaten

1. Bouw een nieuwe APK via EAS Build (zie stap 2)
2. Kopieer de nieuwe APK naar de tablet
3. Installeer de nieuwe APK over de bestaande installatie
4. Instellingen en database blijven behouden

---

## 13. Foutmeldingen controleren

1. Open het **Beheermenu** (5x logo tikken + pincode)
2. Bekijk de sectie **Synchronisatie** voor synchronisatiefouten
3. Bekijk het **Technisch logboek** onderaan voor gedetailleerde informatie
4. Exporteer het logboek door de tekst te kopiëren

**Veelvoorkomende fouten:**

| Fout | Oplossing |
|------|-----------|
| HTTP 404 | Controleer de server URL |
| Verbindingsfout | Controleer de WiFi-verbinding van de tablet |
| Ongeldige kolomnamen | Controleer het CSV formaat (eerste regel) |
| Leeg bestand | Controleer of het CSV bestand niet leeg is |

---

## 14. Reservekopie instellingen

De instellingen worden lokaal opgeslagen op de tablet. Maak periodiek een reservekopie:

1. **Via ADB:**
```bash
adb backup -f prijszuil_backup.ab com.yourcompany.prijszuil
```

2. **Handmatig noteren:**
   - Server URL (te zien in beheermenu)
   - Pincode (standaard: 1234)
   - Terugkeertijd instelling

Bij verlies van de tablet zijn de artikelen eenvoudig te herstellen door opnieuw te synchroniseren met de server.

---

## Controlelijst voor ingebruikname

- [ ] App geïnstalleerd op tablet
- [ ] WiFi verbinding geconfigureerd
- [ ] Server URL ingesteld in beheermenu
- [ ] Eerste synchronisatie geslaagd (aantal artikelen > 0)
- [ ] Barcodescanner aangesloten en getest
- [ ] Scanner verstuurt Enter na elke scan
- [ ] Terugkeertijd ingesteld (standaard: 10 seconden)
- [ ] Scherm altijd aan ingeschakeld
- [ ] Kioskmodus geactiveerd
- [ ] Pincode gewijzigd van standaard 1234

---

## Beheermenu snel overzicht

| Actie | Hoe |
|-------|-----|
| Beheermenu openen | 5x snel op logo tikken, dan pincode invoeren |
| Standaard pincode | 1234 |
| Terug naar prijszuil | Knop "Terug naar prijszuil" onderaan beheermenu |
| Handmatige sync | Beheermenu → Nu synchroniseren |

