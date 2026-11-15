"use client";

import { ClipboardCheck, Star, Table2, User, Menu } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Link, usePathname } from "@/i18n/navigation";
import { CabinetHeader } from "@/components/layout/CabinetHeader";
import { Guard } from "@/components/layout/Guard";
import type { Me } from "@/lib/api/types";

const ITEMS = [
  { href: "/seller/products", icon: Table2 },
  { href: "/seller/requests", icon: ClipboardCheck },
  { href: "/seller/profile", icon: User },
  { href: "/subscribe", icon: Star },
] as const;

function Sidebar({ me }: { me: Me }) {
  const t = useTranslations("Seller");
  const labels = t.raw("m") as string[];
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <nav aria-label={t("menu")} className="md:flex-[1_1_220px] md:max-w-[260px] bg-white border-b md:border-b-0 md:border-r border-line px-[14px] py-3 md:py-5 flex flex-col gap-1 box-border">
      <button type="button" className="md:hidden flex items-center gap-2 h-11 px-3 rounded-[10px] border border-field bg-white font-semibold text-[15px]" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Menu size={18} aria-hidden />{t("menu")}
      </button>
      <div className={`${open ? "flex" : "hidden"} md:flex flex-col gap-1`}>
        {ITEMS.map((it, i) => {
          const on = pathname.startsWith(it.href);
          const Icon = it.icon;
          return (
            <Link key={it.href} href={it.href} aria-current={on ? "page" : undefined}
              className={`flex items-center gap-3 px-3 h-11 rounded-[10px] text-[15px] ${on ? "font-bold bg-primary-soft !text-primary-onsoft" : "font-medium !text-text2 hover:bg-chip"}`}>
              <Icon size={20} aria-hidden />
              <span className="flex-1">{labels[i]}</span>
              {i === 1 && me.new_requests > 0 && <span className="bg-primary text-white text-[12px] font-bold px-2 py-[2px] rounded-full">{me.new_requests}</span>}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

export function SellerShell({ children }: { children: (me: Me) => ReactNode }) {
  return (
    <Guard roles={["seller"]}>
      {(me) => (
        <div className="min-h-screen flex flex-col">
          <CabinetHeader me={me} />
          <div className="flex flex-col md:flex-row flex-1">
            <Sidebar me={me} />
            <main className="flex-[999_1_640px] min-w-0 px-4 py-6 sm:px-7 sm:pt-7 sm:pb-10 flex flex-col gap-5 box-border">{children(me)}</main>
          </div>
        </div>
      )}
    </Guard>
  );
}
