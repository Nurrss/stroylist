"use client";

import { useTranslations } from "next-intl";
import { StaticPage } from "@/components/layout/StaticPage";

// Placeholder: the customer provides the privacy policy (personal data is stored in Kazakhstan).
export default function PrivacyPage() {
  const t = useTranslations("Main");
  return <StaticPage title={t("f_privacy")}><p className="m-0">—</p></StaticPage>;
}
