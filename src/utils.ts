import { CountryData } from "./types";

export function parseCSV(text: string): CountryData[] {
  const rows = text.trim().split("\n");
  const headers = rows[0].split(";").map((h) => h.trim());
  return rows.slice(1).map((line) => {
    const cols = line.split(";");
    const obj: any = {};
    headers.forEach((h, i) => {
      let val: any = cols[i]?.trim() ?? "";
      if (/^[\d,]+$/.test(val)) {
        val = parseFloat(val.replace(",", "."));
      }
      obj[h] = val;
    });
    return obj as CountryData;
  });
}

export function map(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  return ((value - inMin) * (outMax - outMin)) / (inMax - inMin) + outMin;
}

export function adjustValue(
  value: number,
  lowestScore: number | null,
  highestScore: number | null
): number {
  value = Math.max(0, Math.min(100, value));
  if (value == null || lowestScore == null || highestScore == null) {
    return map(value, 0, 100, 100, 1);
  }
  return map(value, lowestScore, highestScore - 1, 100, 1);
}
