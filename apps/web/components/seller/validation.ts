// Mirrors apps/api/app/products/validation.py so bad cells are highlighted before saving.
export const FIELDS = ["material", "width_mm", "length_mm", "thickness_mm", "qty", "price_kzt", "city", "note"] as const;
export type Field = (typeof FIELDS)[number];
export const NUMERIC: Field[] = ["width_mm", "length_mm", "thickness_mm", "qty", "price_kzt"];
export const REQUIRED: Field[] = ["material", "width_mm", "length_mm", "thickness_mm", "qty", "price_kzt", "city"];

const LIMITS: Partial<Record<Field, [number, number, boolean]>> = {
  width_mm: [0.1, 10000, false],
  length_mm: [0.1, 10000, false],
  thickness_mm: [0.1, 10000, false],
  qty: [1, 100000, true],
  price_kzt: [1, 100000000, true],
};
const TEXT: Partial<Record<Field, number>> = { material: 120, city: 80, note: 500 };

export function parseNum(v: string): number | null {
  const s = v.replace(/[\s ]/g, "").replace(",", ".");
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export function validate(field: Field, raw: string): string | null {
  const v = raw.trim();
  if (field in TEXT) {
    if (field !== "note" && !v) return "required";
    if (v.length > TEXT[field]!) return "too_long";
    return null;
  }
  if (!v) return "required";
  const n = parseNum(v);
  if (n === null) return "not_number";
  const [lo, hi, int] = LIMITS[field]!;
  if (int && !Number.isInteger(n)) return "not_integer";
  if (n < lo || n > hi) return "out_of_range";
  return null;
}

/** what we send: numbers cleaned of spaces, comma → dot */
export function clean(field: Field, raw: string): string {
  const v = raw.trim();
  return NUMERIC.includes(field) ? v.replace(/[\s ]/g, "").replace(",", ".") : v;
}
