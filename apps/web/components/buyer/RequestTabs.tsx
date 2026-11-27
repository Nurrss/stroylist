"use client";

import { Download } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export function RequestTabs({ tab, onExcel, excelDisabled }: { tab: "order" | "draft" | "list"; onExcel?: () => void; excelDisabled?: boolean }) {
  const t = useTranslations("BuyerRequest");
  const cls = (on: boolean) => `flex items-center font-semibold text-[15px] h-[42px] px-[18px] rounded-[9px] ${on ? "bg-white !text-ink shadow-[0_1px_3px_rgba(14,21,37,0.15)]" : "!text-muted"}`;
  return (
    <div className="flex flex-wrap justify-between items-center gap-3">
      <nav aria-label={t("tabs_aria")} className="flex flex-wrap bg-[#E9ECF0] rounded-[12px] p-1">
        <Link href="/buyer/order" aria-current={tab === "order" ? "page" : undefined} className={cls(tab === "order")}>{t("tab_order")}</Link>
        <Link href="/buyer/request" aria-current={tab === "draft" ? "page" : undefined} className={cls(tab === "draft")}>{t("tab_draft")}</Link>
        <Link href="/buyer/requests" aria-current={tab === "list" ? "page" : undefined} className={cls(tab === "list")}>{t("tab_list")}</Link>
      </nav>
      {onExcel && <button type="button" onClick={onExcel} disabled={excelDisabled} className="btn btn-secondary h-11 px-4 text-[15px]">
        <Download size={18} className="text-success-icon" aria-hidden />{tab === "draft" ? t("xlsx_draft") : t("xlsx_all")}
      </button>}
    </div>
  );
}

export function BuyerSubHeaderLink() {
  const c = useTranslations("common");
  return <><div className="flex-auto" /><Link href="/catalog" className="hidden md:inline text-[15px] font-semibold">{c("to_catalog")}</Link></>;
}
