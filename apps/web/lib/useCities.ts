"use client";

import { useTranslations } from "next-intl";

/** City names are stored in Russian; this shows them in the UI language. */
export function useCityName() {
  const t = useTranslations("cities");
  return (c: string) => (t.has(c) ? t(c) : c);
}
