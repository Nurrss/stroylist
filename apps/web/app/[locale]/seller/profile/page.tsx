"use client";

import { ProfileForm } from "@/components/common/ProfileForm";
import { SellerShell } from "@/components/seller/SellerShell";

export default function SellerProfilePage() {
  return <SellerShell>{(me) => <ProfileForm me={me} />}</SellerShell>;
}
