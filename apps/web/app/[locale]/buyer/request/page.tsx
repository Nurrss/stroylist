"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { BuyerShell } from "@/components/buyer/BuyerShell";
import { BuyerSubHeaderLink, RequestTabs } from "@/components/buyer/RequestTabs";
import { useCart } from "@/components/buyer/useCart";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { Link, useRouter } from "@/i18n/navigation";
import { api, ApiError, download } from "@/lib/api/client";
import type { CartLine } from "@/lib/api/types";
import { fmtKzt, fmtSize, swatch } from "@/lib/format";
import { useCityName } from "@/lib/useCities";

function Qty({ line, onSet, disabled }: { line: CartLine; onSet: (q: number) => void; disabled: boolean }) {
  const t = useTranslations("BuyerRequest");
  const btn = "w-9 h-9 rounded-[8px] border border-field bg-white text-[18px] leading-none";
  return (
    <span className="flex items-center justify-center gap-[6px]">
      <button type="button" aria-label={`${t("less")}: ${line.material}`} className={btn} disabled={disabled || line.qty <= 1} onClick={() => onSet(line.qty - 1)}>−</button>
      <input aria-label={`${t("c_need")}: ${line.material}`} inputMode="numeric" value={line.qty} disabled={disabled}
        onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); if (n >= 1) onSet(Math.min(n, line.stock)); }}
        className="w-12 h-9 text-center font-bold tnum border border-transparent hover:border-field rounded-[8px] bg-transparent" />
      <button type="button" aria-label={`${t("more")}: ${line.material}`} className={btn} disabled={disabled || line.qty >= line.stock} onClick={() => onSet(line.qty + 1)}>+</button>
    </span>
  );
}

function Draft() {
  const t = useTranslations("BuyerRequest");
  const c = useTranslations("common");
  const locale = useLocale();
  const city = useCityName();
  const router = useRouter();
  const qc = useQueryClient();
  const { cart, isLoading, error, put, remove, refetch } = useCart();
  const [comment, setComment] = useState("");
  const submit = useMutation({
    mutationFn: () => api<{ requests: unknown[] }>("/api/buyer/cart/submit", { json: { comment } }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ["cart"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
      void qc.invalidateQueries({ queryKey: ["buyer-requests"] });
      router.push(`/buyer/requests?sent=${r.requests.length}`);
    },
    onError: (e) => { if (e instanceof ApiError && e.code === "cart_invalid") void refetch(); },
  });
  const busy = put.isPending || remove.isPending || submit.isPending;
  const available = cart?.groups.filter((g) => g.lines.some((l) => l.available)) ?? [];

  return (
    <>
      <RequestTabs tab="draft" onExcel={() => void download("/api/buyer/cart/export.xlsx")} excelDisabled={!cart?.count} />
      <div className="flex flex-col gap-[18px]">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h_draft")}</h1>
          <span className="text-[15px] text-muted">{t("sub_draft")}</span>
        </div>
        <ErrorBox error={error || put.error || remove.error || submit.error} />
        {isLoading ? <Spinner /> : !cart?.count ? (
          <div className="bg-white border border-line rounded-[16px] p-10 text-center text-muted flex flex-col gap-4 items-center">
            {t("empty")}
            <Link href="/catalog" className="btn btn-primary h-11 px-5 !text-white">{c("to_catalog")}</Link>
          </div>
        ) : (
          <>
            {cart.groups.map((g) => (
              <div key={g.seller_id} className="bg-white border border-line rounded-[16px] overflow-hidden">
                <div className="flex flex-wrap justify-between items-center gap-2 px-[18px] py-[14px] border-b border-line bg-thead">
                  <span className="flex flex-col gap-[2px]"><strong className="text-[16px]">{g.seller_name}</strong><span className="text-[13px] text-muted">{city(g.seller_city)}</span></span>
                  <span className="text-[15px]">{t("sum")} <strong className="tnum">{fmtKzt(g.total_kzt)}</strong></span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] border-collapse text-[14px]">
                    <thead><tr className="text-text2 text-left">
                      <th scope="col" className="px-[18px] py-[10px] font-semibold">{t("c_mat")}</th>
                      <th scope="col" className="p-[10px] font-semibold text-right">{t("c_size")}</th>
                      <th scope="col" className="p-[10px] font-semibold text-right">{t("c_avail")}</th>
                      <th scope="col" className="p-[10px] font-semibold text-center">{t("c_need")}</th>
                      <th scope="col" className="p-[10px] font-semibold text-right">{t("c_price")}</th>
                      <th scope="col" className="px-[18px] py-[10px] font-semibold text-right">{t("c_sum")}</th>
                      <th scope="col" className="w-12"><span className="sr-only">{t("remove")}</span></th>
                    </tr></thead>
                    <tbody>
                      {g.lines.map((l) => (
                        <tr key={l.product_id} className={`border-t border-divider ${l.available ? "" : "opacity-60"}`}>
                          <td className="px-[18px] py-[10px] font-semibold"><span className="flex items-center gap-[10px]"><span className="w-[14px] h-[14px] rounded-[4px] flex-none" style={{ background: swatch(l.material) }} />{l.material}</span>
                            {!l.available && <span className="block text-[12px] font-normal text-accent-on">{t("unavailable")}</span>}</td>
                          <td className="p-[10px] text-right tnum whitespace-nowrap">{fmtSize(l.width_mm, l.length_mm, l.thickness_mm, locale)}</td>
                          <td className="p-[10px] text-right text-muted tnum">{l.stock}</td>
                          <td className="py-[6px] px-[10px]"><Qty line={l} disabled={busy || !l.available} onSet={(q) => put.mutate({ id: l.product_id, qty: q })} /></td>
                          <td className="p-[10px] text-right tnum whitespace-nowrap">{fmtKzt(l.price_kzt)}</td>
                          <td className="px-[18px] py-[10px] text-right font-bold tnum whitespace-nowrap">{fmtKzt(l.sum_kzt)}</td>
                          <td className="pr-3"><button type="button" aria-label={`${t("remove")}: ${l.material}`} disabled={busy} onClick={() => remove.mutate(l.product_id)} className="w-9 h-9 border-0 rounded-[8px] bg-transparent text-faint hover:bg-chip flex items-center justify-center"><Trash2 size={18} aria-hidden /></button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            <label className="flex flex-col gap-[6px] text-[14px] font-semibold">{t("comment")}
              <textarea rows={3} maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} placeholder={t("comment_ph")} className="font-normal text-[15px] px-[14px] py-3 border border-field rounded-[10px] resize-y" />
            </label>
            <div className="flex flex-wrap items-center gap-4 bg-white border border-line rounded-[16px] px-[18px] py-4">
              <span className="flex-auto text-[16px]">{t("total")} <strong className="text-[20px] tnum">{fmtKzt(cart.total_kzt)}</strong> <span className="text-muted">· {t("sellers", { n: available.length })}</span></span>
              <button type="button" disabled={busy || available.length === 0} onClick={() => submit.mutate()} className="btn btn-primary text-[16px] !font-bold h-[50px] px-6 rounded-[12px]">{t("send")}</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

export default function BuyerDraftPage() {
  return (
    <BuyerShell middle={() => <BuyerSubHeaderLink />}>
      {() => <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-6 pt-7 pb-12 box-border flex flex-col gap-5"><Draft /></main>}
    </BuyerShell>
  );
}
