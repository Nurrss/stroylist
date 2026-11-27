"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { Clock, Search, Table2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthLayout, FieldLabel } from "@/components/auth/AuthLayout";
import { CodeInput } from "@/components/auth/CodeInput";
import { DemoCodeHint } from "@/components/auth/DemoCodeHint";
import { mmss, useTimer } from "@/components/auth/Countdown";
import { GuestOnly } from "@/components/layout/Guard";
import { ErrorBox, useErrorText } from "@/components/ui/States";
import { useRouter } from "@/i18n/navigation";
import { api, ApiError } from "@/lib/api/client";
import type { Me } from "@/lib/api/types";
import { fmtDayMonth, fmtNum, formatPhone } from "@/lib/format";
import { homeFor, useConfig } from "@/lib/hooks";
import { useCityName } from "@/lib/useCities";

function validPhone(v: string): boolean {
  // same rule as the API: Kazakhstan numbers, +7 and 10 digits
  let d = v.replace(/\D/g, "");
  if (d.length === 11 && (d[0] === "7" || d[0] === "8")) d = d.slice(1);
  return d.length === 10;
}

const schema = z.object({
  name: z.string().trim().min(2, "required").max(120),
  city: z.string().min(2, "required"),
  phone: z.string().refine(validPhone, "phone_invalid"),
  email: z.union([z.literal(""), z.string().email("email_invalid")]),
  password: z.string().min(8, "password_weak").regex(/\d/, "password_weak"),
  consent: z.boolean().refine((v) => v, "consent_required"),
});
type Form = z.infer<typeof schema>;

export default function RegisterPage() {
  const sp = useSearchParams();
  const verifyPhone = sp.get("verify");
  const [phone, setPhone] = useState<string | null>(verifyPhone);
  return (
    <GuestOnly>
      <AuthLayout mode="reg">
        {phone ? <VerifyStep phone={phone} onBack={() => setPhone(null)} resendFirst={!!verifyPhone} /> : <RegisterForm onSent={setPhone} />}
      </AuthLayout>
    </GuestOnly>
  );
}

function RegisterForm({ onSent }: { onSent: (phone: string) => void }) {
  const t = useTranslations("Auth");
  const e = useTranslations("errors");
  const locale = useLocale();
  const city = useCityName();
  const { data: cfg } = useConfig();
  const sp = useSearchParams();
  const [role, setRole] = useState<"seller" | "buyer">(sp.get("role") === "buyer" ? "buyer" : "seller");
  const [error, setError] = useState<unknown>(null);
  const errText = useErrorText();
  const { register, handleSubmit, formState: { errors, isSubmitting }, setError: setFieldError } = useForm<Form>({
    resolver: zodResolver(schema),
    defaultValues: { name: "", city: "Алматы", phone: "", email: "", password: "", consent: false },
  });
  const price = role === "seller" ? cfg?.price_seller ?? 99990 : cfg?.price_buyer ?? 19990;
  const trialEnd = new Date(Date.now() + (cfg?.trial_days ?? 3) * 86400_000).toISOString();
  const cities = cfg?.cities ?? ["Алматы", "Астана", "Шымкент", "Караганда", "Актобе", "Атырау"];

  async function onSubmit(f: Form) {
    setError(null);
    try {
      const r = await api<{ phone: string }>("/api/auth/register", { json: { ...f, role, locale } });
      onSent(r.phone);
    } catch (err) {
      if (err instanceof ApiError && err.code === "validation") {
        const fields = (err.data.fields ?? {}) as Record<string, string>;
        for (const [k, v] of Object.entries(fields)) setFieldError(k as keyof Form, { message: v });
      } else if (err instanceof ApiError && err.code === "phone_taken") setFieldError("phone", { message: "phone_taken" });
      else if (err instanceof ApiError && err.code === "email_taken") setFieldError("email", { message: "email_taken" });
      else setError(err);
    }
  }
  const msg = (k: keyof Form) => { const m = errors[k]?.message; return m ? (e.has(m) ? e(m) : errText(null)) : undefined; };

  const roles = [
    { key: "seller" as const, title: t("seller"), desc: t("seller_d"), price: cfg?.price_seller ?? 99990, Icon: Table2 },
    { key: "buyer" as const, title: t("buyer"), desc: t("buyer_d"), price: cfg?.price_buyer ?? 19990, Icon: Search },
  ];

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-[22px]" noValidate>
      <div className="flex flex-col gap-[6px]">
        <h1 className="m-0 text-[30px] font-extrabold h-tight">{t("reg_h")}</h1>
        <p className="m-0 text-[16px] text-muted">{t("reg_p")}</p>
      </div>
      <fieldset className="border-0 m-0 p-0 flex flex-col gap-[10px]">
        <legend className="text-[14px] font-semibold mb-[10px] p-0">{t("role_q")}</legend>
        <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
          {roles.map((r) => {
            const on = r.key === role;
            return (
              <button key={r.key} type="button" aria-pressed={on} onClick={() => setRole(r.key)}
                className={`text-left flex flex-col gap-2 p-4 rounded-[14px] bg-white border-2 ${on ? "border-primary shadow-[0_0_0_4px_#EAEEFB]" : "border-line"}`}>
                <span className="flex items-center justify-between gap-2">
                  <span className="w-10 h-10 rounded-[10px] bg-primary-soft text-primary flex items-center justify-center"><r.Icon size={22} aria-hidden /></span>
                  <span className={`w-5 h-5 rounded-full box-border bg-white ${on ? "border-[6px] border-primary" : "border-2 border-[#B8C0CC]"}`} />
                </span>
                <span className="text-[17px] font-bold text-ink">{r.title}</span>
                <span className="text-[14px] text-muted leading-[1.4]">{r.desc}</span>
                <span className="text-[15px] font-bold text-ink">{fmtNum(r.price)} {t("per_month")}</span>
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex gap-3 items-start bg-accent-soft border border-accent-border rounded-[12px] px-4 py-[14px]">
        <Clock size={22} className="text-accent-on flex-none" aria-hidden />
        <div className="flex flex-col gap-[2px]">
          <span className="text-[15px] font-bold text-accent-deep">{t("trial_h")}</span>
          <span className="text-[14px] text-[#6B4600] leading-[1.45]">{t("trial_txt", { d: fmtDayMonth(trialEnd, locale), p: fmtNum(price) })}</span>
        </div>
      </div>

      <ErrorBox error={error} />
      <div className="grid gap-[14px] grid-cols-[repeat(auto-fit,minmax(220px,1fr))]">
        <FieldLabel label={role === "seller" ? t("company") : t("name")} error={msg("name")}>
          <input className="field" type="text" autoComplete={role === "seller" ? "organization" : "name"} placeholder={role === "seller" ? t("company_ph") : t("name_ph")} aria-invalid={!!errors.name} {...register("name")} />
        </FieldLabel>
        <FieldLabel label={t("city")} error={msg("city")}>
          <select className="field" {...register("city")}>{cities.map((c) => <option key={c} value={c}>{city(c)}</option>)}</select>
        </FieldLabel>
        <FieldLabel label={t("phone")} error={msg("phone")}>
          <input className="field" type="tel" autoComplete="tel" placeholder="+7 (___) ___-__-__" aria-invalid={!!errors.phone} {...register("phone")} />
        </FieldLabel>
        <FieldLabel label="Email" error={msg("email")}>
          <input className="field" type="email" autoComplete="email" placeholder="name@mail.kz" aria-invalid={!!errors.email} {...register("email")} />
        </FieldLabel>
      </div>
      <FieldLabel label={t("password")} error={msg("password")}>
        <input className="field" type="password" autoComplete="new-password" placeholder={t("pass_ph")} aria-invalid={!!errors.password} {...register("password")} />
      </FieldLabel>
      <div className="flex flex-col gap-1">
        <label className="flex gap-[10px] items-start text-[14px] text-text2 leading-[1.45]">
          <input type="checkbox" className="w-[18px] h-[18px] mt-[1px] accent-primary" {...register("consent")} />
          <span>{t("agree")}</span>
        </label>
        {errors.consent && <span className="text-[13px] font-medium text-[#B42318]">{msg("consent")}</span>}
      </div>
      <button type="submit" disabled={isSubmitting} className="btn btn-primary text-[16px] font-bold py-4 rounded-[12px]">{t("reg_btn")}</button>
      <p className="m-0 text-center text-[13px] text-muted">{t("after", { p: fmtNum(price) })}</p>
    </form>
  );
}

function VerifyStep({ phone, onBack, resendFirst }: { phone: string; onBack: () => void; resendFirst: boolean }) {
  const t = useTranslations("Verify");
  const r = useTranslations("Recovery");
  const router = useRouter();
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [sentAt, setSentAt] = useState(resendFirst ? 0 : Date.now());
  const left = useTimer(resendFirst ? 0 : 60, sentAt);

  async function resend() {
    setError(null);
    try {
      await api("/api/auth/sms/resend", { json: { phone, purpose: "register" } });
      setSentAt(Date.now());
    } catch (e) { setError(e); }
  }
  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      const me = await api<Me>("/api/auth/register/verify", { json: { phone, code } });
      qc.setQueryData(["me"], me);
      router.replace(homeFor(me));
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-[6px]">
        <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h")}</h1>
        <p className="m-0 text-[15px] text-muted leading-[1.5]">{t("p")} <strong className="text-ink tnum">{formatPhone(phone)}</strong></p>
      </div>
      <ErrorBox error={error} />
      <DemoCodeHint />
      <CodeInput value={code} onChange={setCode} label={r("code")} digitLabel={r("digit")} invalid={error instanceof ApiError && error.code === "code_invalid"} />
      {left > 0 ? (
        <span className="text-[14px] text-muted">{t("resend_in")} <strong className="text-ink tnum">{mmss(left)}</strong></span>
      ) : (
        <button type="button" onClick={resend} className="self-start text-[14px] font-semibold text-primary bg-transparent border-0 p-0">{t("resend")}</button>
      )}
      <button type="button" onClick={confirm} disabled={busy || code.length !== 6} className="btn btn-primary text-[16px] font-bold h-[52px] rounded-[12px]">{t("confirm")}</button>
      <button type="button" onClick={onBack} className="text-[14px] font-semibold text-primary bg-transparent border-0 p-2">{t("change")}</button>
    </div>
  );
}
