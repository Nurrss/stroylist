"use client";

import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, Download, MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Fragment, useState } from "react";
import { BuyerShell } from "@/components/buyer/BuyerShell";
import { BuyerSubHeaderLink, RequestTabs } from "@/components/buyer/RequestTabs";
import { Badge, REQ_TONE } from "@/components/ui/Badge";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { api, download } from "@/lib/api/client";
import type { ReqStatus, RequestDetail, RequestList } from "@/lib/api/types";
import { fmtDate, fmtKzt, fmtSize, formatPhone } from "@/lib/format";
import { useCityName } from "@/lib/useCities";

function Detail({ id }: { id: string }) {
  const t = useTranslations("SellerRequests");
  const locale = useLocale();
  const { data } = useQuery({ queryKey: ["buyer-request", id], queryFn: () => api<RequestDetail>(`/api/buyer/requests/${id}`) });
  if (!data) return <Spinner />;
  return (
    <div className="flex flex-col gap-3 px-4 py-4 bg-thead">
      <div className="flex flex-wrap gap-2 items-center">
        <a href={`tel:${data.counterpart.phone}`} className="flex items-center h-9 px-3 rounded-[10px] bg-primary-soft !text-primary-onsoft text-[14px] font-bold tnum">{formatPhone(data.counterpart.phone)}</a>
        <a href={data.counterpart.whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-center gap-[6px] h-9 px-3 rounded-[10px] bg-success-soft !text-success-on text-[14px] font-bold"><MessageCircle size={16} aria-hidden />WhatsApp</a>
        {data.comment && <span className="text-[14px] text-text2 whitespace-pre-wrap break-words">«{data.comment}»</span>}
      </div>
      <table className="w-full border-collapse text-[14px] bg-white rounded-[10px] overflow-hidden">
        <tbody>
          {data.items.map((it, i) => (
            <tr key={i} className="border-t border-divider first:border-t-0">
              <td className="px-3 py-2 font-semibold">{it.material}</td>
              <td className="px-3 py-2 text-right tnum whitespace-nowrap">{fmtSize(it.width_mm, it.length_mm, it.thickness_mm, locale)}</td>
              <td className="px-3 py-2 text-right tnum">{it.qty_requested} × {fmtKzt(it.price_kzt)}</td>
              <td className="px-3 py-2 text-right font-bold tnum whitespace-nowrap">{fmtKzt(it.sum_kzt)}</td>
            </tr>
          ))}
          <tr className="border-t border-line"><td colSpan={3} className="px-3 py-2 font-bold">{t("total")}</td><td className="px-3 py-2 text-right font-extrabold tnum">{fmtKzt(data.total_kzt)}</td></tr>
        </tbody>
      </table>
    </div>
  );
}

function History() {
  const t = useTranslations("BuyerRequest");
  const c = useTranslations("common");
  const locale = useLocale();
  const city = useCityName();
  const sent = Number(useSearchParams().get("sent") ?? 0);
  const [status, setStatus] = useState<ReqStatus | "">("");
  const [open, setOpen] = useState<string | null>(null);
  const qs = status ? `?status=${status}` : "";
  const { data, error, isLoading } = useQuery({ queryKey: ["buyer-requests", status], queryFn: () => api<RequestList>(`/api/buyer/requests${qs}`), refetchInterval: 60_000 });

  return (
    <>
      <RequestTabs tab="list" onExcel={() => void download(`/api/buyer/requests/export.xlsx${qs}`)} excelDisabled={!data?.items.length} />
      <div className="flex flex-col gap-4">
        {sent > 0 && (
          <div role="status" className="flex gap-3 items-center bg-success-soft text-success-on rounded-[12px] px-4 py-[14px] text-[15px] font-semibold">
            <CheckCircle2 size={20} aria-hidden />{t("sent", { n: sent })}
          </div>
        )}
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h_list")}</h1>
          <label className="flex items-center gap-2 text-[14px] text-muted"><span className="sr-only">{t("c_status")}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as ReqStatus | "")} className="text-[14px] h-[42px] px-[10px] border border-field rounded-[10px] bg-white text-ink">
              <option value="">{t("all")}</option>
              {(["new", "in_progress", "done", "rejected"] as const).map((s) => <option key={s} value={s}>{c(`statuses.${s}`)}{data ? ` · ${data.counts[s] ?? 0}` : ""}</option>)}
            </select>
          </label>
        </div>
        <ErrorBox error={error} />
        {isLoading ? <Spinner /> : (
          <div className="bg-white border border-line rounded-[16px] overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-[14px]">
              <thead><tr className="bg-thead text-text2 text-left">
                <th scope="col" className="px-4 py-3 font-semibold">{t("c_n")}</th>
                <th scope="col" className="p-3 font-semibold">{t("c_date")}</th>
                <th scope="col" className="p-3 font-semibold">{t("c_seller")}</th>
                <th scope="col" className="p-3 font-semibold text-right">{t("c_items")}</th>
                <th scope="col" className="p-3 font-semibold text-right">{t("c_sum")}</th>
                <th scope="col" className="p-3 font-semibold">{t("c_status")}</th>
                <th scope="col" className="px-4 py-3 font-semibold text-right">{t("c_excel")}</th>
              </tr></thead>
              <tbody>
                {data?.items.map((h) => (
                  <Fragment key={h.id}>
                    <tr className="border-t border-divider">
                      <td className="px-4 py-3 font-bold tnum">
                        <button type="button" aria-expanded={open === h.id} onClick={() => setOpen(open === h.id ? null : h.id)} className="bg-transparent border-0 p-0 font-bold text-primary tnum">№ {h.number}</button>
                      </td>
                      <td className="p-3 tnum">{fmtDate(h.created_at, locale)}</td>
                      <td className="p-3"><span className="flex flex-col gap-[2px]"><strong>{h.counterpart.name}</strong><span className="text-[13px] text-muted">{city(h.counterpart.city)}</span></span></td>
                      <td className="p-3 text-right">{h.items_count}</td>
                      <td className="p-3 text-right font-bold tnum whitespace-nowrap">{fmtKzt(h.total_kzt)}</td>
                      <td className="p-3"><Badge tone={REQ_TONE[h.status]!} size="md">{c(`statuses.${h.status}`)}</Badge></td>
                      <td className="py-2 px-4 text-right">
                        <button type="button" onClick={() => void download(`/api/buyer/requests/${h.id}/export.xlsx`)} aria-label={t("dl_one", { n: h.number })}
                          className="inline-flex items-center gap-[6px] text-[13px] font-bold h-9 px-3 rounded-[8px] border border-field bg-white text-success-on"><Download size={16} aria-hidden />.xlsx</button>
                      </td>
                    </tr>
                    {open === h.id && <tr><td colSpan={7} className="p-0"><Detail id={h.id} /></td></tr>}
                  </Fragment>
                ))}
              </tbody>
            </table>
            {data?.items.length === 0 && <div className="px-6 py-12 text-center text-muted text-[15px]">{t("list_empty")}</div>}
          </div>
        )}
      </div>
    </>
  );
}

export default function BuyerRequestsPage() {
  return (
    <BuyerShell middle={() => <BuyerSubHeaderLink />}>
      {() => <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-6 pt-7 pb-12 box-border flex flex-col gap-5"><History /></main>}
    </BuyerShell>
  );
}
