// Mirrors apps/api/app/products/validation.py so bad cells are highlighted before saving.
// edge_* = кромка L1/L2 (long sides), W1/W2 (short sides): "1" = on, "" = off
export const EDGES = ["edge_l1", "edge_l2", "edge_w1", "edge_w2"] as const;
export const FIELDS = ["material", "width_mm", "length_mm", "qty", ...EDGES, "note"] as const;
export type Field = (typeof FIELDS)[number];
export const isEdge = (f: Field): f is (typeof EDGES)[number] => (EDGES as readonly string[]).includes(f);
const TRUTHY = new Set(["1", "true", "да", "иә", "yes", "y", "+", "x", "х", "✓", "v"]);
/** pasted / typed edge value → "1" or "" */
export const edgeVal = (raw: string) => (TRUTHY.has(raw.trim().toLowerCase()) ? "1" : "");
export const NUMERIC: Field[] = ["width_mm", "length_mm", "qty"];
export const REQUIRED: Field[] = ["material", "width_mm", "length_mm", "qty"];

const LIMITS: Partial<Record<Field, [number, number, boolean]>> = {
  width_mm: [0.1, 10000, false],
  length_mm: [0.1, 10000, false],
  qty: [1, 100000, true],
};
const TEXT: Partial<Record<Field, number>> = { material: 120, note: 500 };

export function parseNum(v: string): number | null {
  const s = v.replace(/[\s ]/g, "").replace(",", ".");
  if (!s || !/^-?\d+(\.\d+)?$/.test(s)) return null;
  return Number(s);
}

export function validate(field: Field, raw: string): string | null {
  if (isEdge(field)) return null;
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
  if (isEdge(field)) return edgeVal(raw) ? "1" : "0";
  const v = raw.trim();
  return NUMERIC.includes(field) ? v.replace(/[\s ]/g, "").replace(",", ".") : v;
}
