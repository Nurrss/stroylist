"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useLocale, useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { FieldLabel } from "@/components/auth/AuthLayout";
import { ErrorBox } from "@/components/ui/States";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import type { Me } from "@/lib/api/types";
import { fmtLongDate, formatPhone } from "@/lib/format";
import { useConfig } from "@/lib/hooks";
import { useCityName } from "@/lib/useCities";

export function ProfileForm({ me }: { me: Me }) {
  const t = useTranslations("Profile");
  const a = useTranslations("Auth");
  const c = useTranslations("common");
  const locale = useLocale();
  const city = useCityName();
  const { data: cfg } = useConfig();
  const qc = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const [name, setName] = useState(me.name);
  const [cityV, setCity] = useState(me.city);
  const [email, setEmail] = useState(me.email ?? "");
  const [lang, setLang] = useState(me.locale);
  const [error, setError] = useState<unknown>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const cities = cfg?.cities ?? [];

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null); setOk(false);
    try {
      const m = await api<Me>("/api/users/me", { method: "PATCH", json: { name, city: cityV, email: email || null, locale: lang } });
      qc.setQueryData(["me"], m);
      setOk(true);
      if (m.locale !== locale) {
        document.cookie = `locale=${m.locale}; path=/; max-age=31536000; samesite=lax`;
        router.replace(pathname, { locale: m.locale });
      }
    } catch (err) { setError(err); } finally { setBusy(false); }
  }

  return (
    <div className="flex flex-col gap-5 max-w-[720px]">
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] font-extrabold h-tight">{me.role === "seller" ? t("title_seller") : t("title")}</h1>
        <span className="text-[15px] text-muted">{me.role === "seller" ? t("sub") : t("sub_buyer")}</span>
      </div>
      <form onSubmit={submit} className="bg-white border border-line rounded-[16px] p-6 flex flex-col gap-4">
        <ErrorBox error={error} />
        {ok && <div role="status" className="rounded-[12px] bg-success-soft text-success-on px-4 py-3 text-[14px] font-semibold">{c("saved")}</div>}
        <div className="grid gap-[14px] grid-cols-[repeat(auto-fit,minmax(240px,1fr))]">
          <FieldLabel label={me.role === "seller" ? a("company") : a("name")}><input className="field" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={120} required /></FieldLabel>
          <FieldLabel label={a("city")}>
            <select className="field" value={cityV} onChange={(e) => setCity(e.target.value)}>
              {[...new Set([cityV, ...cities])].filter(Boolean).map((x) => <option key={x} value={x}>{city(x)}</option>)}
            </select>
          </FieldLabel>
          <FieldLabel label={a("phone")}><input className="field bg-thead" value={formatPhone(me.phone)} readOnly aria-describedby="phone-note" /></FieldLabel>
          <FieldLabel label="Email"><input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></FieldLabel>
          <FieldLabel label={t("language")}>
            <select className="field" value={lang} onChange={(e) => setLang(e.target.value as Me["locale"])}>
              <option value="kk">Қазақша</option><option value="ru">Русский</option><option value="en">English</option>
            </select>
          </FieldLabel>
        </div>
        <span id="phone-note" className="text-[13px] text-muted">{t("phone_note")}</span>
        <button type="submit" disabled={busy} className="btn btn-primary self-start h-11 px-5 text-[15px]">{c("save")}</button>
      </form>
      <div className="bg-white border border-line rounded-[16px] p-6 flex flex-wrap items-center gap-4 justify-between">
        <span className="flex flex-col gap-1"><span className="text-[13px] text-muted">{t("until")}</span><strong className="text-[16px]">{fmtLongDate(me.access_ends_at, locale)}</strong></span>
        <Link href="/subscribe" className="btn btn-secondary h-11 px-4 text-[15px]">{t("extend")}</Link>
      </div>
    </div>
  );
}
