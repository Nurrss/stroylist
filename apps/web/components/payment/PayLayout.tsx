"use client";

import type { ReactNode } from "react";
import { ProfileMenu, RoleChip } from "@/components/layout/CabinetHeader";
import { Guard } from "@/components/layout/Guard";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { Logo } from "@/components/ui/Logo";
import type { Me } from "@/lib/api/types";

/** Header + centered main of Payment.dc.html */
export function PayLayout({ children }: { children: (me: Me) => ReactNode }) {
  return (
    <Guard roles={["seller", "buyer"]} needAccess={false}>
      {(me) => (
        <div className="min-h-screen flex flex-col">
          <header className="bg-white border-b border-line">
            <div className="max-w-[1240px] mx-auto w-full box-border px-4 sm:px-6 py-[14px] flex flex-wrap items-center gap-x-6 gap-y-4">
              <Logo className="flex-auto" />
              <RoleChip role={me.role} />
              <LangSwitch />
              <ProfileMenu me={me} />
            </div>
          </header>
          <main className="flex-1 max-w-[1040px] w-full mx-auto px-4 sm:px-6 py-10 sm:py-12 box-border">{children(me)}</main>
        </div>
      )}
    </Guard>
  );
}

export const card = "max-w-[560px] mx-auto bg-white border border-line rounded-[22px] p-6 sm:p-10 flex flex-col gap-5 text-center items-center";
