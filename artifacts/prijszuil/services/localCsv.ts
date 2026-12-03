// Web-stub
export async function loadLocalCSV(): Promise<string> {
  throw new Error("Niet beschikbaar op web");
}

export function getLocalProducts(): Array<{
  barcode: string;
  artikelnummer: string;
  omschrijving: string;
  prijs_excl: number;
  prijs_incl: number;
}> {
  return [];
}
