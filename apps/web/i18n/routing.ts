import { defineRouting } from "next-intl/routing";

export const locales = ["kk", "ru", "en"] as const;
export type Locale = (typeof locales)[number];

export const routing = defineRouting({
  locales,
  defaultLocale: "ru",
  localeCookie: { name: "locale", maxAge: 60 * 60 * 24 * 365 },
});
