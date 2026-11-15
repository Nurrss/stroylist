"use client";

import { BuyerShell } from "@/components/buyer/BuyerShell";
import { BuyerSubHeaderLink } from "@/components/buyer/RequestTabs";
import { ProfileForm } from "@/components/common/ProfileForm";

export default function BuyerProfilePage() {
  return (
    <BuyerShell middle={() => <BuyerSubHeaderLink />}>
      {(me) => <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-6 pt-7 pb-12 box-border"><ProfileForm me={me} /></main>}
    </BuyerShell>
  );
}
