"use client";

import { ClipboardList, LayoutGrid, ShoppingBasket, User } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { CabinetHeader } from "@/components/layout/CabinetHeader";
import { Guard } from "@/components/layout/Guard";
import { Link, usePathname } from "@/i18n/navigation";
import type { Me } from "@/lib/api/types";

/** Bottom tab bar from Mobile.dc.html (without the excluded favourites / chats) */
function BottomNav({ me }: { me: Me }) {
  const c = useTranslations("common.buyer_menu");
  const pathname = usePathname();
  const tabs = [
    { href: "/catalog", label: c("catalog"), Icon: LayoutGrid },
    { href: "/buyer/request", label: c("request"), Icon: ShoppingBasket, badge: me.cart_count },
    { href: "/buyer/requests", label: c("my_requests"), Icon: ClipboardList },
    { href: "/buyer/profile", label: c("profile"), Icon: User },
  ];
  return (
    <nav aria-label={c("catalog")} className="md:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-line grid grid-cols-4 pt-[6px] pb-[calc(10px+env(safe-area-inset-bottom))] px-1">
      {tabs.map(({ href, label, Icon, badge }) => {
        const on = pathname === href;
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`relative flex flex-col items-center gap-1 py-[6px] text-[12px] font-semibold ${on ? "!text-primary" : "!text-muted"}`}>
            <Icon size={22} aria-hidden />{label}
            {!!badge && <span className="absolute top-0 left-1/2 ml-2 bg-primary text-white text-[11px] font-bold px-[6px] rounded-full">{badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function BuyerShell({ middle, children }: { middle?: (me: Me) => ReactNode; children: (me: Me) => ReactNode }) {
  return (
    <Guard roles={["buyer"]}>
      {(me) => (
        <div className="min-h-screen flex flex-col pb-[76px] md:pb-0">
          <CabinetHeader me={me} middle={middle?.(me)} />
          {children(me)}
          <BottomNav me={me} />
        </div>
      )}
    </Guard>
  );
}
