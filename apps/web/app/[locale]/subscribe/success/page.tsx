"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Loader2, XCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { card, PayLayout } from "@/components/payment/PayLayout";
import { ErrorBox } from "@/components/ui/States";
import { Link } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import type { Me, Payment } from "@/lib/api/types";
import { fmtLongDate, fmtNum, formatPhone } from "@/lib/format";

function Success({ me }: { me: Me }) {
  const t = useTranslations("Payment");
  const x = useTranslations("Payment2");
  const locale = useLocale();
  const qc = useQueryClient();
  const pid = useSearchParams().get("pid") ?? "";
  // The subscription turns on only via the provider webhook; this page just waits for it.
  const { data: p, error, refetch, isFetching } = useQuery({
    queryKey: ["payment", pid],
    queryFn: () => api<Payment>(`/api/payments/by-provider/${encodeURIComponent(pid)}`),
    enabled: !!pid,
    refetchInterval: (q) => (q.state.data?.status === "pending" ? 3000 : false),
  });
  useEffect(() => { if (p?.status === "paid") void qc.invalidateQueries({ queryKey: ["me"] }); }, [p?.status, qc]);

  if (error) return <div className={card}><ErrorBox error={error} /></div>;
  if (!p || p.status === "pending") {
    return (
      <div className={card}>
        <Loader2 size={40} className="text-primary animate-spin" aria-hidden />
        <h1 className="m-0 text-[24px] font-extrabold h-tight">{x("waiting")}</h1>
        <button type="button" disabled={isFetching} onClick={() => void refetch()} className="btn btn-secondary self-stretch h-12 text-[15px]">{x("i_paid")}</button>
        {p && <p className="m-0 text-[14px] text-muted leading-[1.5]">{x("not_yet")}</p>}
      </div>
    );
  }
  if (p.status !== "paid") {
    return (
      <div className={card}>
        <span className="w-16 h-16 rounded-full bg-accent-soft text-accent-on flex items-center justify-center"><XCircle size={32} aria-hidden /></span>
        <h1 className="m-0 text-[28px] font-extrabold h-tight">{x("failed_h")}</h1>
        <p className="m-0 text-[16px] text-[#475263]">{x("failed_p")}</p>
        <Link href="/subscribe" className="self-stretch text-center bg-primary hover:bg-primary-hover !text-white text-[16px] font-bold p-4 rounded-[12px]">{x("try_again")}</Link>
      </div>
    );
  }
  const home = me.role === "seller" ? "/seller/products" : "/buyer/order";
  return (
    <div className={card}>
      <span className="w-16 h-16 rounded-full bg-success-soft text-success-icon flex items-center justify-center"><Check size={32} strokeWidth={2.5} aria-hidden /></span>
      <h1 className="m-0 text-[30px] font-extrabold h-tight">{t("ok_h")}</h1>
      <p className="m-0 text-[16px] text-[#475263] leading-[1.55]">{t("ok_p")}</p>
      <div className="self-stretch flex flex-col gap-[10px] bg-thead rounded-[14px] p-[18px] text-left text-[15px]">
        <div className="flex justify-between gap-3"><span className="text-muted">{t("plan")}</span><strong>{t(p.plan === "seller" ? "plan_seller" : "plan_buyer")}</strong></div>
        <div className="flex justify-between gap-3"><span className="text-muted">{t("paid")}</span><strong className="tnum">{fmtNum(p.amount_kzt)} ₸</strong></div>
        <div className="flex justify-between gap-3"><span className="text-muted">{t("until")}</span><strong>{fmtLongDate(p.access_until, locale)}</strong></div>
        <div className="flex justify-between gap-3"><span className="text-muted">{t("receipt_l")}</span><strong className="break-all text-right">{p.receipt_to.startsWith("+") ? formatPhone(p.receipt_to) : p.receipt_to}</strong></div>
      </div>
      <Link href={home} className="self-stretch text-center bg-primary hover:bg-primary-hover !text-white text-[16px] font-bold p-4 rounded-[12px]">{t("continue")}</Link>
    </div>
  );
}

export default function SuccessPage() {
  return <PayLayout>{(me) => <Success me={me} />}</PayLayout>;
}
