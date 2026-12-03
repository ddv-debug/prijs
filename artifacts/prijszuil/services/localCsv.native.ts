// Native versie: laad artikelen direct uit het gebundelde JSON-bestand.
// JSON wordt door Metro als gewone JS-module gebundeld — geen expo-asset nodig.
import productsData from "../assets/products.json";

export async function loadLocalCSV(): Promise<string> {
  // Retourneer een lege string — data wordt direct via getLocalProducts() gebruikt.
  // Deze functie wordt niet aangeroepen; zie loadLocalProducts().
  return "";
}

export function getLocalProducts(): Array<{
  barcode: string;
  artikelnummer: string;
  omschrijving: string;
  prijs_excl: number;
  prijs_incl: number;
}> {
  return productsData as Array<{
    barcode: string;
    artikelnummer: string;
    omschrijving: string;
    prijs_excl: number;
    prijs_incl: number;
  }>;
}
