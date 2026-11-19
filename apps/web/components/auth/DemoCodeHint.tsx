"use client";

import { useTranslations } from "next-intl";
import { useConfig } from "@/lib/hooks";

/** Shown only when the API runs with DEMO_SMS_CODE (public preview without a real SMS provider). */
export function DemoCodeHint() {
  const t = useTranslations("Verify");
  const { data } = useConfig();
  if (!data?.demo_sms_code) return null;
  return (
    <p role="note" className="m-0 rounded-[10px] bg-[#FFF4DF] px-[14px] py-[10px] text-[14px] font-medium text-[#7A4B00]">
      {t("demo_code", { code: data.demo_sms_code })}
    </p>
  );
}
