export function fmtNum(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
}

export function fmtKzt(n: number): string {
  return `${fmtNum(n)} ₸`;
}

/** "12.5" → "12,5" (ru/kk), "12.5" (en); "16.0" → "16" */
export function fmtMm(v: string | number, locale: string): string {
  const n = typeof v === "number" ? v : parseFloat(v);
  if (Number.isNaN(n)) return String(v);
  const s = Number.isInteger(n) ? String(n) : n.toFixed(1);
  return locale === "en" ? s : s.replace(".", ",");
}

/** width × length only (buyer side does not show thickness) */
export function fmtWL(w: string, l: string, locale: string): string {
  return `${fmtMm(w, locale)} × ${fmtMm(l, locale)}`;
}

export function fmtSize(w: string, l: string, t: string, locale: string): string {
  return `${fmtMm(w, locale)} × ${fmtMm(l, locale)} × ${fmtMm(t, locale)}`;
}

const TZ = "Asia/Almaty";
const intlLocale = (l: string) => (l === "kk" ? "kk-KZ" : l === "en" ? "en-GB" : "ru-RU");

export function fmtDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" })
    .format(new Date(iso));
}

export function fmtDateTime(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
  }).format(new Date(iso));
}

export function fmtLongDate(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, day: "numeric", month: "long", year: "numeric" })
    .format(new Date(iso));
}

export function fmtDayMonth(iso: string | null | undefined, locale: string): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TZ, day: "numeric", month: "long" })
    .format(new Date(iso));
}

/** days between the Almaty calendar date of iso and today (0 = today) */
export function daysAgo(iso: string): number {
  const d = (x: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(x);
  const a = new Date(d(new Date(iso))).getTime();
  const b = new Date(d(new Date())).getTime();
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function initials(name: string): string {
  const parts = name.replace(/[«»"'().,]/g, " ").split(/[\s-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "•";
}

export function formatPhone(p: string): string {
  const m = /^\+7(\d{3})(\d{3})(\d{2})(\d{2})$/.exec(p);
  return m ? `+7 ${m[1]} ${m[2]} ${m[3]} ${m[4]}` : p;
}

/** Material colour swatch, same mapping as the design */
const SW: [string, string][] = [
  ["Bkwalnut", "#5A3A2A"], ["Eichesil", "#2E4650"], ["Cherry", "#9A4F3C"], ["МДФ", "#C9B79A"],
  ["Фанера", "#D9B77A"], ["ДВП", "#B08A62"], ["Гипсокартон", "#C8CDD3"], ["ЛДСП", "#9A4F3C"],
];
export function swatch(material: string): string {
  return SW.find(([k]) => material.includes(k))?.[1] ?? "#D5DAE1";
}

/** A request line from a Мебельщик's cutting list has no material: shown as Длина × Ширина (as typed). */
export const isOrderItem = (it: { material: string }) => !it.material;

export function fmtItemSize(it: { material: string; width_mm: string; length_mm: string }, locale: string): string {
  return isOrderItem(it) ? fmtWL(it.length_mm, it.width_mm, locale) : fmtWL(it.width_mm, it.length_mm, locale);
}
