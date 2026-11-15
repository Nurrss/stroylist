"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import type { ReactNode } from "react";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { Logo } from "@/components/ui/Logo";

/** Two-column layout of Auth.dc.html */
export function AuthLayout({ mode, children }: { mode: "login" | "reg"; children: ReactNode }) {
  const t = useTranslations("Auth");
  const router = useRouter();
  const side = t.raw("side_list") as string[];
  return (
    <div className="min-h-screen flex flex-wrap">
      <aside className="flex-[1_1_440px] bg-dark text-white px-6 py-8 sm:px-12 sm:py-10 flex flex-col gap-10 box-border">
        <Logo dark />
        <div className="hidden sm:flex flex-col gap-4 mt-6">
          <h2 className="m-0 text-[36px] leading-[1.15] font-extrabold h-tight">{t("side_h")}</h2>
          <p className="m-0 text-[17px] leading-[1.55] text-dark-text">{t("side_p")}</p>
        </div>
        <div className="hidden sm:flex flex-col gap-[18px]">
          {side.map((s) => (
            <span key={s} className="flex gap-3 items-start text-[16px] leading-[1.45] text-[#E4E8F0]"><Check size={20} strokeWidth={2.5} className="text-accent flex-none mt-[1px]" aria-hidden />{s}</span>
          ))}
        </div>
        <div className="hidden sm:flex mt-auto bg-dark-3 rounded-[16px] p-5 flex-col gap-[6px]">
          <span className="text-[13px] font-semibold text-accent uppercase tracking-[0.06em]">{t("trial_label")}</span>
          <span className="text-[17px] font-semibold">{t("trial_side")}</span>
        </div>
      </aside>
      <main className="flex-[999_1_560px] min-w-0 flex flex-col px-4 sm:px-6 pt-8 pb-12 box-border">
        <div className="flex justify-end"><LangSwitch tone="muted" /></div>
        <div className="w-full max-w-[520px] mx-auto mt-8 flex flex-col gap-6">
          <div role="tablist" aria-label={`${t("tab_login")} / ${t("tab_reg")}`} className="grid grid-cols-2 bg-[#E9ECF0] rounded-[12px] p-1">
            {(["login", "reg"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => router.push(m === "login" ? "/login" : "/register")}
                className={`border-0 font-semibold text-[15px] h-11 rounded-[9px] ${mode === m ? "bg-white text-ink shadow-[0_1px_3px_rgba(14,21,37,0.15)]" : "bg-transparent text-muted"}`}>
                {m === "login" ? t("tab_login") : t("tab_reg")}
              </button>
            ))}
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}

export function FieldLabel({ label, error, children, extra }: { label: ReactNode; error?: string; children: ReactNode; extra?: ReactNode }) {
  return (
    <label className="flex flex-col gap-[6px] text-[14px] font-semibold">
      {extra ? <span className="flex justify-between gap-2">{label}{extra}</span> : label}
      {children}
      {error && <span className="text-[13px] font-medium text-[#B42318]">{error}</span>}
    </label>
  );
}
