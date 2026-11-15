"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AuthLayout, FieldLabel } from "@/components/auth/AuthLayout";
import { GuestOnly } from "@/components/layout/Guard";
import { ErrorBox } from "@/components/ui/States";
import { Link, useRouter } from "@/i18n/navigation";
import { api, ApiError } from "@/lib/api/client";
import type { Me } from "@/lib/api/types";
import { homeFor } from "@/lib/hooks";

export default function LoginPage() {
  const t = useTranslations("Auth");
  const router = useRouter();
  const qc = useQueryClient();
  const next = useSearchParams().get("next");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const me = await api<Me>("/api/auth/login", { json: { login, password } });
      qc.setQueryData(["me"], me);
      document.cookie = `locale=${me.locale}; path=/; max-age=31536000; samesite=lax`;
      const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
      router.replace(me.access_active && safeNext ? safeNext : homeFor(me), { locale: me.locale });
    } catch (err) {
      if (err instanceof ApiError && err.code === "phone_not_verified") {
        router.push(`/register?verify=${encodeURIComponent(String(err.data.phone ?? ""))}`);
        return;
      }
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <GuestOnly>
      <AuthLayout mode="login">
        <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-[6px]">
            <h1 className="m-0 text-[30px] font-extrabold h-tight">{t("login_h")}</h1>
            <p className="m-0 text-[16px] text-muted">{t("login_p")}</p>
          </div>
          <ErrorBox error={error} />
          <FieldLabel label={t("login_id")}>
            <input className="field !h-12" type="text" autoComplete="username" placeholder="+7 (___) ___-__-__" value={login} onChange={(e) => setLogin(e.target.value)} required />
          </FieldLabel>
          <FieldLabel label={t("password")} extra={<Link href="/reset-password" className="font-medium">{t("forgot")}</Link>}>
            <input className="field !h-12" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </FieldLabel>
          <button type="submit" disabled={busy || !login || !password} className="btn btn-primary text-[16px] font-bold py-4 rounded-[12px]">{t("login_btn")}</button>
          <p className="m-0 text-center text-[14px] text-muted">
            {t("no_acc")} <Link href="/register" className="font-semibold">{t("tab_reg")}</Link>
          </p>
        </form>
      </AuthLayout>
    </GuestOnly>
  );
}
