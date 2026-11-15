"use client";

import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { usePathname, useRouter } from "@/i18n/navigation";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Me } from "@/lib/api/types";

const LANGS = [["kk", "KZ"], ["ru", "RU"], ["en", "EN"]] as const;

export function LangSwitch({ tone = "light", compact = false }: { tone?: "light" | "muted"; compact?: boolean }) {
  const locale = useLocale();
  const t = useTranslations("common");
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const qc = useQueryClient();
  const [, start] = useTransition();

  function pick(code: string) {
    if (code === locale) return;
    document.cookie = `locale=${code}; path=/; max-age=31536000; samesite=lax`;
    const me = qc.getQueryData<Me | null>(["me"]);
    if (me) void api("/api/users/me", { method: "PATCH", json: { locale: code } }).then((m) => qc.setQueryData(["me"], m)).catch(() => {});
    const qs = search.toString();
    start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { locale: code }));
  }

  return (
    <div role="group" aria-label={t("lang")} className={`flex ${compact ? "rounded-[9px] p-[2px]" : "rounded-[10px] p-[3px]"} ${tone === "muted" ? "bg-[#E9ECF0]" : "bg-chip"}`}>
      {LANGS.map(([code, label]) => {
        const on = code === locale;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            aria-pressed={on}
            onClick={() => pick(code)}
            className={`border-0 font-semibold ${compact ? "min-w-[36px] h-[32px] text-[13px] rounded-[7px]" : "min-w-[44px] h-[38px] text-[14px] rounded-[8px]"} ${on ? "bg-white text-ink shadow-[0_1px_3px_rgba(14,21,37,0.15)]" : "bg-transparent text-muted"}`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
