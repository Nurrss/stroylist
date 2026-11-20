"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { SellerShell } from "@/components/seller/SellerShell";
import { Badge, REQ_TONE } from "@/components/ui/Badge";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { EdgeList } from "@/components/common/EdgeList";
import { usePathname, useRouter } from "@/i18n/navigation";
import { api, download } from "@/lib/api/client";
import type { ReqStatus, RequestDetail, RequestList } from "@/lib/api/types";
import { fmtDate, fmtDateTime, fmtKzt, fmtSize, formatPhone } from "@/lib/format";
import { useCityName } from "@/lib/useCities";

const FILTERS: (ReqStatus | "all")[] = ["all", "new", "in_progress", "done"];

function Requests() {
  const t = useTranslations("SellerRequests");
  const c = useTranslations("common");
  const locale = useLocale();
  const city = useCityName();
  const qc = useQueryClient();
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const [filter, setFilter] = useState<ReqStatus | "all">((sp.get("status") as ReqStatus) || "all");
  const [sel, setSel] = useState<string | null>(sp.get("id"));
  const labels = t.raw("f") as string[];
  const qs = filter === "all" ? "" : `?status=${filter}`;
  const list = useQuery({ queryKey: ["seller-requests", filter], queryFn: () => api<RequestList>(`/api/seller/requests${qs}`), refetchInterval: 60_000 });
  const items = list.data?.items ?? [];
  const current = sel ?? items[0]?.id ?? null;
  const detail = useQuery({ queryKey: ["seller-request", current], queryFn: () => api<RequestDetail>(`/api/seller/requests/${current}`), enabled: !!current });

  useEffect(() => {
    const p = new URLSearchParams();
    if (filter !== "all") p.set("status", filter);
    if (sel) p.set("id", sel);
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }, [filter, sel, router, pathname]);

  const mut = useMutation({
    mutationFn: (status: ReqStatus) => api<RequestDetail>(`/api/seller/requests/${current}/status`, { method: "PATCH", json: { status } }),
    onSuccess: (d) => {
      qc.setQueryData(["seller-request", d.id], d);
      void qc.invalidateQueries({ queryKey: ["seller-requests"] });
      void qc.invalidateQueries({ queryKey: ["me"] });
    },
  });

  const d = detail.data;
  const acts: [string, ReqStatus, boolean][] = !d ? [] : d.status === "new" ? [[t("accept"), "in_progress", true], [t("reject"), "rejected", false]]
    : d.status === "in_progress" ? [[t("complete"), "done", true], [t("reject"), "rejected", false]] : [[t("reopen"), "in_progress", false]];

  return (
    <>
      <div className="flex flex-wrap justify-between items-center gap-3">
        <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("h1")}</h1>
        <div className="flex flex-wrap gap-[10px] items-center">
          <div role="group" aria-label={t("f_status")} className="flex flex-wrap bg-[#E9ECF0] rounded-[10px] p-[3px]">
            {FILTERS.map((f, i) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => { setFilter(f); setSel(null); }}
                className={`border-0 font-semibold text-[14px] px-3 h-9 rounded-[8px] ${filter === f ? "bg-white text-ink shadow-[0_1px_3px_rgba(14,21,37,0.1)]" : "bg-transparent text-muted"}`}>
                {labels[i]}{f !== "all" && list.data ? ` · ${list.data.counts[f] ?? 0}` : ""}
              </button>
            ))}
          </div>
          <button type="button" onClick={() => void download(`/api/seller/requests/export.xlsx${qs}`)} className="btn btn-secondary h-[42px] px-4 text-[15px]"><Download size={18} className="text-success-icon" aria-hidden />{t("xlsx_list")}</button>
        </div>
      </div>
      <ErrorBox error={list.error || mut.error} />
      {list.isLoading ? <Spinner /> : items.length === 0 ? (
        <div className="bg-white border border-line rounded-[16px] p-10 text-center text-muted">{t("empty")}</div>
      ) : (
        <div className="flex flex-wrap gap-[18px] items-start">
          <div className="flex-[1_1_300px] flex flex-col gap-[10px]">
            {items.map((r) => {
              const on = r.id === current;
              return (
                <button key={r.id} type="button" aria-pressed={on} onClick={() => setSel(r.id)}
                  className={`text-left flex flex-col gap-[6px] p-4 rounded-[14px] bg-white ${on ? "border-2 border-primary" : "border border-line hover:border-field"}`}>
                  <span className="flex justify-between gap-2 items-center"><strong className="text-[15px] tnum">№ {r.number}</strong><Badge tone={REQ_TONE[r.status]!}>{c(`statuses.${r.status}`)}</Badge></span>
                  <span className="text-[15px] font-semibold">{r.counterpart.name}</span>
                  <span className="text-[13px] text-muted tnum">{fmtDate(r.created_at, locale)} · {t("items", { n: r.items_count })} · {fmtKzt(r.total_kzt)}</span>
                </button>
              );
            })}
          </div>
          <div className="flex-[999_1_520px] min-w-0 bg-white border border-line rounded-[16px] p-5 sm:p-[22px] flex flex-col gap-[18px]">
            {!d ? <Spinner /> : (
              <>
                <div className="flex flex-wrap justify-between gap-3 items-start">
                  <div className="flex flex-col gap-1">
                    <span className="flex gap-[10px] items-center flex-wrap"><h2 className="m-0 text-[22px] font-extrabold">{t("request", { n: d.number })}</h2><Badge tone={REQ_TONE[d.status]!}>{c(`statuses.${d.status}`)}</Badge></span>
                    <span className="text-[14px] text-muted tnum">{fmtDateTime(d.created_at, locale)}</span>
                  </div>
                  <button type="button" onClick={() => void download(`/api/seller/requests/${d.id}/export.xlsx`)} className="btn btn-secondary h-10 px-[14px] text-[14px] !font-bold !text-success-on"><Download size={18} aria-hidden />{t("xlsx_one")}</button>
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-3 items-center bg-thead rounded-[12px] px-4 py-[14px]">
                  <span className="flex flex-col gap-[2px] flex-[1_1_200px]"><span className="text-[13px] text-muted">{t("buyer")}</span><strong className="text-[16px]">{d.counterpart.name}</strong><span className="text-[14px] text-text2">{city(d.counterpart.city)}</span></span>
                  <a href={`tel:${d.counterpart.phone}`} className="flex items-center h-10 px-[14px] rounded-[10px] bg-primary-soft !text-primary-onsoft text-[14px] font-bold tnum">{formatPhone(d.counterpart.phone)}</a>
                  <a href={d.counterpart.whatsapp} target="_blank" rel="noopener noreferrer" className="flex items-center gap-[6px] h-10 px-[14px] rounded-[10px] bg-success-soft !text-success-on text-[14px] font-bold"><MessageCircle size={18} aria-hidden />WhatsApp</a>
                </div>
                {d.comment && (
                  <div className="flex flex-col gap-1 border-l-[3px] border-accent py-[2px] pl-3">
                    <span className="text-[13px] text-muted">{t("comment")}</span>
                    <span className="text-[15px] leading-[1.5] whitespace-pre-wrap break-words">{d.comment}</span>
                  </div>
                )}
                <div className="overflow-x-auto border border-line rounded-[12px]">
                  <table className="w-full min-w-[720px] border-collapse text-[14px]">
                    <thead><tr className="bg-thead text-text2 text-left">
                      <th scope="col" className="px-[14px] py-[10px] font-semibold">{t("c_mat")}</th>
                      <th scope="col" className="p-[10px] font-semibold text-right">{t("c_size")}</th>
                      <th scope="col" className="p-[10px] font-semibold text-right">{t("c_need")}</th>
                      <th scope="col" className="p-[10px] font-semibold">{t("c_edge")}</th>
                      <th scope="col" className="p-[10px] font-semibold text-right">{t("c_price")}</th>
                      <th scope="col" className="px-[14px] py-[10px] font-semibold text-right">{t("c_sum")}</th>
                    </tr></thead>
                    <tbody>
                      {d.items.map((it, i) => (
                        <tr key={i} className="border-t border-divider">
                          <td className="px-[14px] py-[10px] font-semibold">{it.material}{!it.product_id && <span className="block text-[12px] font-normal text-muted">{t("deleted")}</span>}</td>
                          <td className="p-[10px] text-right tnum whitespace-nowrap">{fmtSize(it.width_mm, it.length_mm, it.thickness_mm, locale)}</td>
                          <td className={`p-[10px] text-right tnum ${(it.stock ?? 0) < it.qty_requested ? "text-accent-on font-bold" : ""}`}>{it.qty_requested} / {it.stock ?? 0}</td>
                          <td className="p-[10px]"><EdgeList e={it} /></td>
                          <td className="p-[10px] text-right tnum whitespace-nowrap">{fmtKzt(it.price_kzt)}</td>
                          <td className="px-[14px] py-[10px] text-right font-bold tnum whitespace-nowrap">{fmtKzt(it.sum_kzt)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-line bg-thead"><td colSpan={5} className="px-[14px] py-3 font-bold">{t("total")}</td><td className="px-[14px] py-3 text-right font-extrabold text-[16px] tnum whitespace-nowrap">{fmtKzt(d.total_kzt)}</td></tr>
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-wrap gap-[10px]">
                  {acts.map(([label, to, primary]) => (
                    <button key={to + label} type="button" disabled={mut.isPending} onClick={() => mut.mutate(to)}
                      className={`btn h-[46px] px-[18px] text-[15px] !font-bold ${primary ? "btn-primary" : "btn-secondary"}`}>{label}</button>
                  ))}
                </div>
                <span className="text-[13px] text-muted">{t("note")}</span>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}

export default function SellerRequestsPage() {
  return <SellerShell>{() => <Requests />}</SellerShell>;
}
