"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { PublicHeader } from "@/components/layout/PublicHeader";
import { Link } from "@/i18n/navigation";
import { fmtNum } from "@/lib/format";
import { useConfig, useMe } from "@/lib/hooks";

export default function PricingPage() {
  const t = useTranslations("Pricing");
  const { data: cfg } = useConfig();
  const { data: me } = useMe();
  const sp = useSearchParams();
  const initial = (me?.role === "buyer" || sp.get("role") === "buyer") ? "buyer" : "seller";
  const [role, setRole] = useState<"seller" | "buyer">(initial);
  const price = role === "seller" ? cfg?.price_seller ?? 99990 : cfg?.price_buyer ?? 19990;
  const other = role === "seller" ? cfg?.price_buyer ?? 19990 : cfg?.price_seller ?? 99990;
  const items = t.raw(role === "seller" ? "s_items" : "b_items") as string[];
  const tl = t.raw("tl") as [string, string, string][];
  const faq = t.raw("faq") as { q: string; a: string }[];
  const otherLabel = t(role === "seller" ? "other_buyer" : "other_seller").replace(/\d[\d\s]*\d/, fmtNum(other));
  const cta = me && me.role !== "admin" ? "/subscribe" : `/register?role=${role}`;

  return (
    <div className="min-h-screen">
      <PublicHeader nav={false} />
      <main className="max-w-[1040px] mx-auto px-4 sm:px-6 pt-14 pb-[72px] flex flex-col gap-9">
        <div className="flex flex-col items-center text-center gap-3">
          <h1 className="m-0 text-[36px] sm:text-[44px] font-extrabold tracking-[-0.03em]">{t("h1")}</h1>
          <p className="m-0 text-[18px] text-[#475263] max-w-[600px] leading-[1.5]">{t("lead")}</p>
          <div role="group" aria-label={t("role")} className="mt-3 flex bg-[#E9ECF0] rounded-[12px] p-1">
            {(["seller", "buyer"] as const).map((k) => (
              <button key={k} type="button" aria-pressed={role === k} onClick={() => setRole(k)}
                className={`border-0 font-semibold text-[15px] px-5 h-[46px] rounded-[9px] ${role === k ? "bg-white text-ink shadow-[0_1px_3px_rgba(14,21,37,0.15)]" : "bg-transparent text-muted"}`}>
                {t(k)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]">
          <div className="bg-white border-2 border-primary rounded-[22px] p-6 sm:p-9 flex flex-col gap-[18px]">
            <div className="flex justify-between items-center gap-3 flex-wrap">
              <span className="text-[22px] font-bold">{t(role)}</span>
              <span className="bg-accent-soft text-accent-on text-[13px] font-bold px-[10px] py-[6px] rounded-[8px]">{t("trial3")}</span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-[48px] sm:text-[56px] font-extrabold tracking-[-0.03em] tnum">{fmtNum(price)}</span>
              <span className="text-[17px] text-muted">{t("per_month")}</span>
            </div>
            {items.map((it) => (
              <span key={it} className="flex gap-[10px] items-start text-[16px] leading-[1.45]"><Check size={18} strokeWidth={2.5} className="text-success-icon flex-none mt-[2px]" aria-hidden />{it}</span>
            ))}
            <Link href={cta} className="mt-2 text-center bg-primary hover:bg-primary-hover !text-white text-[17px] font-bold px-5 py-[17px] rounded-[12px]">{t("cta")}</Link>
            <span className="text-center text-[14px] text-muted">{t("pay")}</span>
          </div>

          <div className="bg-white border border-line rounded-[22px] p-6 sm:p-9 flex flex-col gap-[22px]">
            <span className="text-[20px] font-bold">{t("how_h")}</span>
            {tl.map(([n, h, p], i) => (
              <div key={n} className="flex gap-4 items-start">
                <span className={`flex-none min-w-9 h-9 px-2 rounded-full flex items-center justify-center font-bold text-[13px] ${i < 2 ? "bg-accent-soft text-accent-on" : "bg-primary text-white"}`}>{i + 1}</span>
                <div className="flex flex-col gap-1">
                  <span className="text-[16px] font-bold">{n} · {h}</span>
                  <span className="text-[15px] text-muted leading-[1.5]">{p.replace("{p}", fmtNum(price))}</span>
                </div>
              </div>
            ))}
            <div className="border-t border-divider pt-[18px] flex flex-col gap-[6px]">
              <span className="text-[14px] text-muted">{t("other")}</span>
              <button type="button" onClick={() => setRole(role === "seller" ? "buyer" : "seller")} className="self-start text-[16px] font-semibold text-primary bg-transparent border-0 py-[6px] px-0">{otherLabel}</button>
            </div>
          </div>
        </div>

        <section className="flex flex-col gap-3">
          <h2 className="m-0 mb-2 text-[26px] font-extrabold">{t("faq_h")}</h2>
          {faq.map((q) => (
            <details key={q.q} className="bg-white border border-line rounded-[14px] px-[22px] py-[18px]">
              <summary className="text-[16px] font-semibold cursor-pointer">{q.q}</summary>
              <p className="mt-[10px] mb-0 text-[15px] text-[#475263] leading-[1.55]">{q.a}</p>
            </details>
          ))}
        </section>
      </main>
    </div>
  );
}
