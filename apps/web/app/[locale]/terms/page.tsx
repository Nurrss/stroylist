"use client";

import { useTranslations } from "next-intl";
import { StaticPage } from "@/components/layout/StaticPage";

// Placeholder: the customer provides the legal text.
export default function TermsPage() {
  const t = useTranslations("Main");
  return <StaticPage title={t("f_terms")}><p className="m-0">—</p></StaticPage>;
}
