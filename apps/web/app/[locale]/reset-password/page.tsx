"use client";

import { Check, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { FieldLabel } from "@/components/auth/AuthLayout";
import { CodeInput } from "@/components/auth/CodeInput";
import { DemoCodeHint } from "@/components/auth/DemoCodeHint";
import { mmss, useTimer } from "@/components/auth/Countdown";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { Logo } from "@/components/ui/Logo";
import { ErrorBox } from "@/components/ui/States";
import { Link } from "@/i18n/navigation";
import { api, ApiError } from "@/lib/api/client";
import { formatPhone } from "@/lib/format";

export default function ResetPage() {
  const t = useTranslations("Recovery");
  const v = useTranslations("Verify");
  const [step, setStep] = useState(1);
  const [phone, setPhone] = useState("");
  const [normPhone, setNormPhone] = useState("");
  const [code, setCode] = useState("");
  const [token, setToken] = useState("");
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState(0);
  const left = useTimer(step === 2 ? 60 : 0, sentAt);
  const rules = t.raw("rules") as string[];
  const checks = [p1.length >= 8, /\d/.test(p1), p1.length > 0 && p1 === p2];

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try { await fn(); } catch (e) { setError(e); } finally { setBusy(false); }
  }
  const send = () => run(async () => {
    const r = await api<{ phone: string }>("/api/auth/reset/start", { json: { phone } });
    setNormPhone(r.phone);
    setSentAt(Date.now());
    setStep(2);
  });
  const resend = () => run(async () => {
    await api("/api/auth/sms/resend", { json: { phone: normPhone, purpose: "reset" } });
    setSentAt(Date.now());
  });
  const verify = () => run(async () => {
    const r = await api<{ reset_token: string }>("/api/auth/reset/verify", { json: { phone: normPhone, code } });
    setToken(r.reset_token);
    setStep(3);
  });
  const save = () => run(async () => {
    await api("/api/auth/reset/confirm", { json: { reset_token: token, password: p1 } });
    setStep(4);
  });
  const masked = normPhone ? formatPhone(normPhone).replace(/^(\+7 \d{3}) \d{3} \d{2}/, "$1 *** **") : "";

  return (
    <div className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-line">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-[14px] flex flex-wrap items-center gap-x-7 gap-y-4">
          <Logo className="flex-auto" />
          <LangSwitch />
        </div>
      </header>
      <main className="flex-1 flex justify-center px-4 sm:px-6 py-10 sm:py-14">
        <div className="w-full max-w-[460px] bg-white border border-line rounded-[20px] p-6 sm:p-9 box-border flex flex-col gap-[22px] self-start">
          <div className="grid grid-cols-3 gap-[6px]" aria-hidden>
            {[1, 2, 3].map((i) => <span key={i} className={`h-1 rounded-[4px] ${step >= i ? "bg-primary" : "bg-line"}`} />)}
          </div>
          <ErrorBox error={error} />
          {step === 1 && (
            <form className="flex flex-col gap-5" onSubmit={(e) => { e.preventDefault(); void send(); }}>
              <div className="flex flex-col gap-[6px]">
                <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h1")}</h1>
                <p className="m-0 text-[15px] text-muted leading-[1.5]">{t("p1")}</p>
              </div>
              <FieldLabel label={t("phone")}>
                <input className="field !h-12 !text-[16px]" type="tel" autoComplete="tel" placeholder="+7 (___) ___-__-__" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </FieldLabel>
              <button type="submit" disabled={busy || phone.replace(/\D/g, "").length < 10} className="btn btn-primary text-[16px] font-bold h-[52px] rounded-[12px]">{t("send")}</button>
              <Link href="/login" className="text-center text-[14px] font-semibold">{t("back")}</Link>
            </form>
          )}
          {step === 2 && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-[6px]">
                <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h2")}</h1>
                <p className="m-0 text-[15px] text-muted leading-[1.5]">{t("p2")} <strong className="text-ink tnum">{masked}</strong></p>
              </div>
              <DemoCodeHint />
              <CodeInput value={code} onChange={setCode} label={t("code")} digitLabel={t("digit")} invalid={error instanceof ApiError && error.code === "code_invalid"} />
              {left > 0 ? (
                <span className="text-[14px] text-muted">{t("resend")} <strong className="text-ink tnum">{mmss(left)}</strong></span>
              ) : (
                <button type="button" onClick={resend} className="self-start text-[14px] font-semibold text-primary bg-transparent border-0 p-0">{v("resend")}</button>
              )}
              <button type="button" onClick={verify} disabled={busy || code.length !== 6} className="btn btn-primary text-[16px] font-bold h-[52px] rounded-[12px]">{t("confirm")}</button>
              <button type="button" onClick={() => { setStep(1); setCode(""); setError(null); }} className="text-[14px] font-semibold text-primary bg-transparent border-0 p-2">{t("change")}</button>
            </div>
          )}
          {step === 3 && (
            <form className="flex flex-col gap-[18px]" onSubmit={(e) => { e.preventDefault(); if (checks.every(Boolean)) void save(); }}>
              <div className="flex flex-col gap-[6px]">
                <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h3")}</h1>
                <p className="m-0 text-[15px] text-muted leading-[1.5]">{t("p3")}</p>
              </div>
              <FieldLabel label={t("newpass")}><input className="field !h-12 !text-[16px]" type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} /></FieldLabel>
              <FieldLabel label={t("repeat")}><input className="field !h-12 !text-[16px]" type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} /></FieldLabel>
              <ul className="list-none m-0 p-0 flex flex-col gap-[6px] text-[14px]">
                {rules.map((r, i) => (
                  <li key={r} className={`flex gap-2 items-center ${checks[i] ? "text-success-on" : "text-muted"}`}>
                    {checks[i] ? <Check size={16} strokeWidth={2.5} aria-hidden /> : <X size={16} aria-hidden />}{r}
                  </li>
                ))}
              </ul>
              <button type="submit" disabled={busy || !checks.every(Boolean)} className="btn btn-primary text-[16px] font-bold h-[52px] rounded-[12px]">{t("save")}</button>
            </form>
          )}
          {step === 4 && (
            <div className="flex flex-col gap-[18px] items-center text-center py-3">
              <span className="w-16 h-16 rounded-full bg-success-soft text-success-icon flex items-center justify-center"><Check size={32} strokeWidth={2.5} aria-hidden /></span>
              <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h4")}</h1>
              <p className="m-0 text-[15px] text-muted leading-[1.5]">{t("p4")}</p>
              <Link href="/login" className="self-stretch text-center bg-primary hover:bg-primary-hover !text-white text-[16px] font-bold p-4 rounded-[12px]">{t("go")}</Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
