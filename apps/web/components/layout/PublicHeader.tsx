"use client";

import { Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { Logo } from "@/components/ui/Logo";
import { homeFor, useMe } from "@/lib/hooks";

/** Header of Main.dc.html; `nav` adds Каталог / Как это работает / Тарифы */
export function PublicHeader({ nav = true }: { nav?: boolean }) {
  const t = useTranslations("Main");
  const c = useTranslations("common");
  const { data: me } = useMe();
  return (
    <header className="bg-white border-b border-line">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-[14px] flex flex-wrap items-center gap-x-7 gap-y-4">
        <Logo className={nav ? "" : "flex-auto"} />
        {nav && (
          <nav aria-label={t("nav_catalog")} className="flex flex-wrap gap-x-[22px] gap-y-1 flex-auto">
            <Link href={me ? homeFor(me) : "/login"} className="!text-text2 text-[15px] font-medium py-[10px]">{t("nav_catalog")}</Link>
            <Link href="/#how" className="!text-text2 text-[15px] font-medium py-[10px]">{t("nav_how")}</Link>
            <Link href="/pricing" className="!text-text2 text-[15px] font-medium py-[10px]">{t("nav_pricing")}</Link>
          </nav>
        )}
        <LangSwitch />
        {me ? (
          <Link href={homeFor(me)} className="!text-ink text-[15px] font-semibold px-4 py-[11px] rounded-[10px] border border-field">{me.name}</Link>
        ) : (
          <Link href="/login" className="!text-ink text-[15px] font-semibold px-4 py-[11px] rounded-[10px] border border-field">{t("login")}</Link>
        )}
        <Link href={me && me.role !== "admin" ? "/subscribe" : "/pricing"} className="flex items-center gap-2 bg-primary hover:bg-primary-hover !text-white text-[15px] font-semibold px-[18px] py-3 rounded-[10px]">
          <Star size={16} aria-hidden />
          {c("subscribe")}
        </Link>
      </div>
    </header>
  );
}

export function Footer() {
  const t = useTranslations("Main");
  const site = process.env.NEXT_PUBLIC_SITE_NAME || "Stroylist";
  return (
    <footer className="bg-white border-t border-line">
      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-7 flex flex-wrap justify-between gap-4 text-[14px] text-muted">
        <span>© {new Date().getFullYear()} {site}</span>
        <div className="flex flex-wrap gap-5">
          <Link href="/terms" className="!text-muted">{t("f_terms")}</Link>
          <Link href="/privacy" className="!text-muted">{t("f_privacy")}</Link>
          <a href="mailto:support@example.kz" className="!text-muted">{t("f_support")}</a>
        </div>
      </div>
    </footer>
  );
}
