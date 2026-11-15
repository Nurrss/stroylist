"use client";

import { FlaskConical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { card, PayLayout } from "@/components/payment/PayLayout";
import { ErrorBox } from "@/components/ui/States";
import { useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";

/** Stand-in for the provider's hosted page (MockPaymentProvider). It triggers a signed webhook on the server. */
function Mock() {
  const x = useTranslations("Payment2");
  const pid = useSearchParams().get("pid") ?? "";
  const router = useRouter();
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  async function go(result: "paid" | "failed") {
    setBusy(true); setError(null);
    try {
      await api(`/api/payments/mock/${encodeURIComponent(pid)}/simulate`, { json: { result } });
      router.replace(`/subscribe/success?pid=${encodeURIComponent(pid)}`);
    } catch (e) { setError(e); setBusy(false); }
  }
  return (
    <div className={card}>
      <span className="w-16 h-16 rounded-full bg-primary-soft text-primary flex items-center justify-center"><FlaskConical size={30} aria-hidden /></span>
      <h1 className="m-0 text-[28px] font-extrabold h-tight">{x("mock_h")}</h1>
      <p className="m-0 text-[15px] text-[#475263] leading-[1.55]">{x("mock_p")}</p>
      <ErrorBox error={error} />
      <div className="self-stretch grid grid-cols-2 gap-3">
        <button type="button" disabled={busy || !pid} onClick={() => void go("paid")} className="btn btn-primary h-[52px] text-[16px] !font-bold rounded-[12px]">{x("mock_pay")}</button>
        <button type="button" disabled={busy || !pid} onClick={() => void go("failed")} className="btn btn-secondary h-[52px] text-[16px] rounded-[12px]">{x("mock_decline")}</button>
      </div>
      <code className="text-[12px] text-muted break-all">{pid}</code>
    </div>
  );
}

export default function MockPayPage() {
  return <PayLayout>{() => <Mock />}</PayLayout>;
}
