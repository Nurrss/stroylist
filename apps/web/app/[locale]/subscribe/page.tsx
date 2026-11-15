"use client";

import { AlertCircle, Check, Lock, Star } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { card, PayLayout } from "@/components/payment/PayLayout";
import { ErrorBox } from "@/components/ui/States";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import type { Me } from "@/lib/api/types";
import { fmtLongDate, fmtNum, formatPhone } from "@/lib/format";
import { useConfig } from "@/lib/hooks";

function Checkout({ me, onBack }: { me: Me; onBack?: () => void }) {
  const t = useTranslations("Payment");
  const x = useTranslations("Payment2");
  const c = useTranslations("common");
  const { data: cfg } = useConfig();
  const locale = useLocale();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const price = fmtNum(me.price_kzt);
  async function pay() {
    setBusy(true); setError(null);
    try {
      const r = await api<{ redirect_url: string | null }>("/api/payments", { json: { locale } });
      if (r.redirect_url) window.location.assign(r.redirect_url);
    } catch (e) { setError(e); setBusy(false); }
  }
  return (
    <div className="flex flex-col gap-6">
      {onBack ? (
        <button type="button" onClick={onBack} className="self-start text-[14px] font-semibold text-primary bg-transparent border-0 py-2 px-0">{t("back")}</button>
      ) : null}
      <h1 className="m-0 text-[28px] sm:text-[32px] font-extrabold h-tight">{t("co_h")}</h1>
      <ErrorBox error={error} />
      <div className="grid gap-6 items-start grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))]">
        <div className="bg-white border border-line rounded-[20px] p-6 sm:p-7 flex flex-col gap-4">
          <span className="text-[14px] font-bold text-muted uppercase tracking-[0.05em]">{t("order")}</span>
          <div className="flex justify-between gap-3 text-[16px]"><span>{t(me.role === "seller" ? "plan_seller" : "plan_buyer")}</span><strong className="tnum">{price} ₸</strong></div>
          <div className="flex justify-between gap-3 text-[15px] text-muted"><span>{t("period")}</span><span>{cfg?.period_days ?? 30} {t("period_v").replace(/^\d+\s*/, "")}</span></div>
          <div className="flex justify-between gap-3 text-[15px] text-muted"><span>{t("account")}</span><span className="text-right break-all">{me.name} · {formatPhone(me.phone)}</span></div>
          <div className="border-t border-divider pt-4 flex justify-between gap-3 text-[20px] font-extrabold"><span>{t("total")}</span><span className="tnum">{price} ₸</span></div>
          <span className="text-[13px] text-muted leading-[1.5]">{t("receipt")}</span>
        </div>
        <div className="bg-white border-2 border-primary rounded-[20px] p-6 sm:p-7 flex flex-col gap-[18px]">
          <span className="text-[18px] font-bold">{t("method")}</span>
          <div className="flex flex-wrap gap-2">
            {["Visa", "Mastercard"].map((m) => <span key={m} className="text-[13px] font-semibold px-3 py-[7px] rounded-[8px] border border-field text-text2">{m}</span>)}
          </div>
          <div className="flex gap-3 items-start bg-thead rounded-[12px] p-[14px] text-left">
            <Lock size={20} className="text-success-icon flex-none" aria-hidden />
            <span className="text-[14px] text-text2 leading-[1.5]">{t("secure")}</span>
          </div>
          <button type="button" disabled={busy} onClick={() => void pay()} className="btn btn-primary text-[17px] !font-bold h-14 rounded-[12px]">{busy ? x("redirecting") : t("pay_now", { p: price })}</button>
          <span className="text-[13px] text-muted text-center">{t("agree")}</span>
          {onBack === undefined && <Link href="/pricing" className="text-center text-[14px] font-semibold">{t("compare")}</Link>}
          <span className="sr-only">{c("subscribe")}</span>
        </div>
      </div>
    </div>
  );
}

function Subscribe({ me }: { me: Me }) {
  const t = useTranslations("Payment");
  const x = useTranslations("Payment2");
  const locale = useLocale();
  const [checkout, setCheckout] = useState(false);
  const saved = t.raw(me.role === "seller" ? "saved_seller" : "saved_buyer") as string[];
  if (checkout) return <Checkout me={me} onBack={() => setCheckout(false)} />;
  if (!me.access_active) {
    return (
      <div className={card}>
        <span className="w-16 h-16 rounded-full bg-accent-soft text-accent-on flex items-center justify-center"><AlertCircle size={32} aria-hidden /></span>
        <h1 className="m-0 text-[28px] sm:text-[30px] font-extrabold h-tight">{t("exp_h")}</h1>
        <p className="m-0 text-[16px] text-[#475263] leading-[1.55]">{t(me.role === "seller" ? "exp_seller" : "exp_buyer")}</p>
        <div className="self-stretch flex flex-col gap-[10px] bg-thead rounded-[14px] p-[18px] text-left">
          {saved.map((s) => <span key={s} className="flex gap-[10px] items-center text-[15px]"><Check size={18} strokeWidth={2.5} className="text-success-icon flex-none" aria-hidden />{s}</span>)}
        </div>
        <button type="button" onClick={() => setCheckout(true)} className="btn btn-primary self-stretch text-[17px] !font-bold h-14 rounded-[12px]">{t("pay_btn", { p: fmtNum(me.price_kzt) })}</button>
        <Link href="/pricing" className="text-[14px] font-semibold">{t("compare")}</Link>
      </div>
    );
  }
  return (
    <div className={card}>
      <span className="w-16 h-16 rounded-full bg-success-soft text-success-icon flex items-center justify-center"><Star size={30} aria-hidden /></span>
      <h1 className="m-0 text-[28px] font-extrabold h-tight">{me.is_trial ? x("choose_role") : x("active_h")}</h1>
      <p className="m-0 text-[16px] text-[#475263] leading-[1.55]">{me.is_trial ? x("trial_p", { d: fmtLongDate(me.trial_ends_at, locale) }) : x("active_p", { d: fmtLongDate(me.access_ends_at, locale) })}</p>
      <button type="button" onClick={() => setCheckout(true)} className="btn btn-primary self-stretch text-[17px] !font-bold h-14 rounded-[12px]">{t("pay_btn", { p: fmtNum(me.price_kzt) })}</button>
      <Link href="/pricing" className="text-[14px] font-semibold">{t("compare")}</Link>
    </div>
  );
}

export default function SubscribePage() {
  return <PayLayout>{(me) => <Subscribe me={me} />}</PayLayout>;
}
