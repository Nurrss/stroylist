"use client";

import { Clock, ClipboardList, LogOut, Star, User } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useRouter } from "@/i18n/navigation";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { Logo } from "@/components/ui/Logo";
import { api } from "@/lib/api/client";
import type { Me } from "@/lib/api/types";
import { fmtLongDate, fmtNum, initials } from "@/lib/format";

export function RoleChip({ role }: { role: Me["role"] }) {
  const c = useTranslations("common");
  const cls = role === "buyer" ? "bg-success-soft text-success-on" : role === "admin" ? "bg-dark text-white" : "bg-primary-soft text-primary-onsoft";
  return <span className={`${cls} text-[13px] font-bold px-[10px] py-[6px] rounded-[8px]`}>{c(role)}</span>;
}

export function ProfileMenu({ me }: { me: Me }) {
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const qc = useQueryClient();
  const router = useRouter();
  useEffect(() => {
    const h = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("click", h);
    return () => document.removeEventListener("click", h);
  }, []);
  async function logout() {
    try { await api("/api/auth/logout", { method: "POST" }); } finally {
      qc.clear();
      router.replace("/login");
    }
  }
  const profileHref = me.role === "seller" ? "/seller/profile" : me.role === "buyer" ? "/buyer/profile" : "/admin";
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-label={c("profile")} aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}
        className="w-11 h-11 rounded-full border-0 bg-dark text-white font-bold text-[15px]">{initials(me.name)}</button>
      {open && (
        <div role="menu" className="absolute right-0 top-[52px] z-30 min-w-[220px] bg-white border border-line rounded-[12px] shadow-[0_16px_40px_-12px_rgba(14,21,37,0.3)] p-2 flex flex-col">
          <div className="px-3 py-2 text-[13px] text-muted border-b border-divider mb-1"><strong className="block text-ink text-[14px]">{me.name}</strong>{me.phone}</div>
          <Link role="menuitem" href={profileHref} className="flex items-center gap-2 px-3 h-10 rounded-[8px] !text-ink text-[14px] hover:bg-chip" onClick={() => setOpen(false)}><User size={16} aria-hidden />{c("profile")}</Link>
          <button role="menuitem" type="button" onClick={logout} className="flex items-center gap-2 px-3 h-10 rounded-[8px] border-0 bg-transparent text-ink text-[14px] text-left hover:bg-chip"><LogOut size={16} aria-hidden />{c("logout")}</button>
        </div>
      )}
    </div>
  );
}

export function TrialBanner({ me }: { me: Me }) {
  const c = useTranslations("common");
  const t = useTranslations(me.role === "seller" ? "Seller" : "Seller");
  const locale = useLocale();
  if (!me.is_trial) return null;
  return (
    <div className="bg-accent-soft border-t border-accent-border px-4 sm:px-6 py-[10px] flex flex-wrap items-center gap-x-4 gap-y-2 text-[14px] text-accent-deep">
      <Clock size={18} aria-hidden />
      <span>
        <strong>{me.days_left <= 1 ? c("trial_last") : c("trial_left", { n: me.days_left })}</strong>{" "}
        {me.role === "seller" ? t("trial_rest") : ""} <span className="tnum">({fmtLongDate(me.trial_ends_at, locale)})</span>
      </span>
      <Link href="/subscribe" className="font-bold !text-accent-deep underline">{t("trial_cta")}</Link>
    </div>
  );
}

/** Header from Seller.dc.html / Buyer.dc.html */
export function CabinetHeader({ me, middle, extra }: { me: Me; middle?: ReactNode; extra?: ReactNode }) {
  const c = useTranslations("common");
  const b = useTranslations("BuyerRequest");
  return (
    <header className="bg-white border-b border-line">
      <div className="px-4 sm:px-6 py-3 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Logo size={32} text={19} />
        <RoleChip role={me.role} />
        {middle ?? <div className="flex-auto" />}
        {me.role === "buyer" && (
          <Link href="/buyer/requests" className="hidden md:flex items-center gap-2 h-11 px-[14px] rounded-[10px] border border-field !text-ink text-[15px] font-semibold">
            <ClipboardList size={18} aria-hidden />{b("tab_list")}
          </Link>
        )}
        {extra}
        <LangSwitch />
        {me.role !== "admin" && (
          <Link href="/subscribe" className="hidden sm:flex items-center gap-2 bg-primary hover:bg-primary-hover !text-white text-[15px] font-semibold px-4 py-[11px] rounded-[10px]">
            <Star size={16} aria-hidden />{c("subscribe")} · {fmtNum(me.price_kzt)} ₸
          </Link>
        )}
        <ProfileMenu me={me} />
      </div>
      <TrialBanner me={me} />
    </header>
  );
}
