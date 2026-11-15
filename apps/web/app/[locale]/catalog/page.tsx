"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ShoppingBasket, Search, SlidersHorizontal, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { BuyerShell } from "@/components/buyer/BuyerShell";
import { ComplaintButton, ContactButtons } from "@/components/buyer/ContactButtons";
import { useCart } from "@/components/buyer/useCart";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import type { CatalogItem, CatalogPage } from "@/lib/api/types";
import { daysAgo, fmtKzt, fmtMm, fmtNum, fmtSize, swatch } from "@/lib/format";
import { useCityName } from "@/lib/useCities";

/** filters live in the URL so a link can be shared */
function useFilters() {
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const get = {
    city: sp.getAll("city"), mat: sp.getAll("mat"), t: sp.get("t") ?? "", q: sp.get("q") ?? "",
    w_min: sp.get("w_min") ?? "", w_max: sp.get("w_max") ?? "", l_min: sp.get("l_min") ?? "", l_max: sp.get("l_max") ?? "",
    sort: sp.get("sort") ?? "new", page: Number(sp.get("page") ?? 1) || 1,
  };
  function set(patch: Partial<Record<string, string | string[] | number>>, keepPage = false) {
    const p = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      p.delete(k);
      if (Array.isArray(v)) v.forEach((x) => p.append(k, x));
      else if (v !== "" && v !== undefined && v !== null && !(k === "sort" && v === "new") && !(k === "page" && v === 1)) p.set(k, String(v));
    }
    if (!keepPage && !("page" in patch)) p.delete("page");
    const s = p.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }
  return { f: get, set, qs: sp.toString() };
}

function SearchBox() {
  const t = useTranslations("Buyer");
  const { f, set } = useFilters();
  const [v, setV] = useState(f.q);
  useEffect(() => setV(f.q), [f.q]);
  useEffect(() => {
    const id = setTimeout(() => { if (v !== f.q) set({ q: v.trim() }); }, 400);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [v]);
  return (
    <label className="order-last md:order-none basis-full md:basis-auto flex-[1_1_320px] flex items-center gap-2 h-11 px-[14px] border border-field rounded-[10px] text-muted bg-thead">
      <Search size={18} aria-hidden />
      <span className="sr-only">{t("search")}</span>
      <input type="search" value={v} onChange={(e) => setV(e.target.value)} placeholder={t("search_ph")} className="text-[15px] border-0 outline-none flex-1 min-w-0 bg-transparent text-ink" />
    </label>
  );
}

function NumInput({ label, value, onCommit, ph }: { label: string; value: string; onCommit: (v: string) => void; ph: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const commit = () => { const c = v.replace(",", ".").replace(/[^\d.]/g, ""); if (c !== value) onCommit(c); };
  return (
    <label className="flex flex-col gap-1 text-[13px] text-muted">{label}
      <input inputMode="decimal" value={v} placeholder={ph} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()}
        className="text-[14px] h-10 px-[10px] border border-field rounded-[8px] min-w-0 text-ink" />
    </label>
  );
}

function Filters({ data, onDone }: { data?: CatalogPage; onDone?: () => void }) {
  const t = useTranslations("Buyer");
  const k = useTranslations("Catalog");
  const locale = useLocale();
  const city = useCityName();
  const { f, set } = useFilters();
  const toggle = (key: "city" | "mat", v: string) => {
    const cur = f[key];
    set({ [key]: cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v] });
  };
  const cities = data?.cities ?? [];
  const extraCities = f.city.filter((c) => !cities.some((x) => x.value === c)).map((value) => ({ value, count: 0 }));
  const mats = data?.materials ?? [];
  const extraMats = f.mat.filter((m) => !mats.some((x) => x.value === m)).map((value) => ({ value, count: 0 }));
  return (
    <aside aria-label={t("filters")} className="bg-white border border-line rounded-[16px] p-5 flex flex-col gap-[22px] box-border">
      <div className="flex justify-between items-center">
        <span className="text-[18px] font-extrabold">{t("filters")}</span>
        <button type="button" onClick={() => set({ city: [], mat: [], t: "", w_min: "", w_max: "", l_min: "", l_max: "", q: "" })} className="text-[14px] font-semibold text-primary bg-transparent border-0 py-2 px-0">{t("reset")}</button>
      </div>
      <fieldset className="border-0 m-0 p-0 flex flex-col gap-[2px]">
        <legend className="text-[14px] font-bold p-0 mb-2 text-text2">{t("city")}</legend>
        {[...cities, ...extraCities].map((c) => (
          <label key={c.value} className="flex items-center gap-[10px] min-h-[38px] text-[15px] cursor-pointer">
            <input type="checkbox" checked={f.city.includes(c.value)} onChange={() => toggle("city", c.value)} className="w-[18px] h-[18px] m-0 accent-primary" />
            <span className="flex-1">{city(c.value)}</span>
            <span className="text-[13px] text-muted tnum">{c.count}</span>
          </label>
        ))}
      </fieldset>
      <fieldset className="border-0 m-0 p-0 flex flex-col gap-[2px]">
        <legend className="text-[14px] font-bold p-0 mb-2 text-text2">{t("material")}</legend>
        {[...mats, ...extraMats].map((m) => (
          <label key={m.value} className="flex items-center gap-[10px] min-h-[38px] text-[15px] cursor-pointer">
            <input type="checkbox" checked={f.mat.includes(m.value)} onChange={() => toggle("mat", m.value)} className="w-[18px] h-[18px] m-0 accent-primary" />
            <span className="w-[14px] h-[14px] rounded-[4px] flex-none" style={{ background: swatch(m.value) }} />
            <span className="flex-1">{m.value}</span>
            <span className="text-[13px] text-muted tnum">{m.count}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-col gap-[10px]">
        <span className="text-[14px] font-bold text-text2">{t("sizes")}</span>
        <div className="grid grid-cols-2 gap-2">
          <NumInput label={t("w_from")} value={f.w_min} ph="0" onCommit={(v) => set({ w_min: v })} />
          <NumInput label={t("w_to")} value={f.w_max} ph="3000" onCommit={(v) => set({ w_max: v })} />
          <NumInput label={t("l_from")} value={f.l_min} ph="0" onCommit={(v) => set({ l_min: v })} />
          <NumInput label={t("l_to")} value={f.l_max} ph="3000" onCommit={(v) => set({ l_max: v })} />
        </div>
        <label className="flex flex-col gap-1 text-[13px] text-muted">{t("thick")}
          <select value={f.t} onChange={(e) => set({ t: e.target.value })} className="text-[14px] h-10 px-2 border border-field rounded-[8px] bg-white text-ink">
            <option value="">{t("any")}</option>
            {(data?.thicknesses ?? []).map((th) => <option key={th} value={String(Number(th))}>{fmtMm(th, locale)}</option>)}
          </select>
        </label>
      </div>
      {onDone && <button type="button" onClick={onDone} className="btn btn-primary h-12 text-[16px]">{k("show")}{data ? ` · ${data.total}` : ""}</button>}
    </aside>
  );
}

function Row({ r, onToggle, pending }: { r: CatalogItem; onToggle: () => void; pending: boolean }) {
  const t = useTranslations("Buyer");
  const k = useTranslations("Catalog");
  const locale = useLocale();
  const city = useCityName();
  const upd = t.raw("upd") as string[];
  const d = daysAgo(r.updated_at);
  const updated = (d < 3 ? upd[d] : undefined) ?? k("upd_days", { n: d });
  return (
    <tr className="border-t border-divider">
      <td className="px-4 py-3" title={r.note || undefined}><span className="flex items-center gap-[10px] font-semibold whitespace-nowrap"><span className="w-[14px] h-[14px] rounded-[4px] flex-none" style={{ background: swatch(r.material) }} />{r.material}</span></td>
      <td className="p-3 text-right tnum whitespace-nowrap">{fmtSize(r.width_mm, r.length_mm, r.thickness_mm, locale)}</td>
      <td className="p-3 text-right tnum whitespace-nowrap">{r.qty} {t("pcs")}</td>
      <td className="p-3 text-right tnum font-bold whitespace-nowrap">{fmtKzt(r.price_kzt)}</td>
      <td className="p-3 text-text2">{city(r.city)}</td>
      <td className="p-3"><span className="flex flex-col gap-[2px]"><span className="font-semibold whitespace-nowrap">{r.seller.name}</span><span className="text-[13px] text-muted">{updated}</span></span></td>
      <td className="py-2 px-3 text-right"><ContactButtons productId={r.id} /></td>
      <td className="py-2 px-4 text-right whitespace-nowrap">
        <span className="inline-flex items-center gap-1">
          <ComplaintButton productId={r.id} title={`${r.material} ${fmtSize(r.width_mm, r.length_mm, r.thickness_mm, locale)} · ${r.seller.name}`} />
          <button type="button" aria-pressed={r.in_cart} disabled={pending} onClick={onToggle}
            className={`text-[14px] font-bold h-10 px-[14px] rounded-[10px] whitespace-nowrap ${r.in_cart ? "border-0 bg-primary text-white" : "border border-field bg-white text-ink"}`}>
            {r.in_cart ? t("added") : t("add")}
          </button>
        </span>
      </td>
    </tr>
  );
}

function Card({ r, onToggle, pending }: { r: CatalogItem; onToggle: () => void; pending: boolean }) {
  const t = useTranslations("Buyer");
  const k = useTranslations("Catalog");
  const locale = useLocale();
  const city = useCityName();
  return (
    <div className="bg-white border border-line rounded-[14px] p-[14px] flex flex-col gap-[10px]">
      <div className="flex items-center gap-2">
        <span className="w-[14px] h-[14px] rounded-[4px] flex-none" style={{ background: swatch(r.material) }} />
        <span className="text-[16px] font-bold flex-1 min-w-0 break-words">{r.material}</span>
        <span className="text-[16px] font-extrabold tnum whitespace-nowrap">{fmtKzt(r.price_kzt)}</span>
      </div>
      <div className="grid grid-cols-3 gap-2 bg-thead rounded-[10px] p-[10px]">
        <span className="flex flex-col gap-[2px]"><span className="text-[12px] text-muted">{k("w")}</span><span className="text-[14px] font-semibold tnum">{fmtMm(r.width_mm, locale)} × {fmtMm(r.length_mm, locale)}</span></span>
        <span className="flex flex-col gap-[2px]"><span className="text-[12px] text-muted">{k("t")}</span><span className="text-[14px] font-semibold">{fmtMm(r.thickness_mm, locale)} мм</span></span>
        <span className="flex flex-col gap-[2px]"><span className="text-[12px] text-muted">{k("q")}</span><span className="text-[14px] font-semibold">{r.qty} {t("pcs")}</span></span>
      </div>
      <div className="flex items-center gap-[10px] flex-wrap">
        <span className="flex-1 min-w-[120px] text-[13px] text-muted">{r.seller.name} · {city(r.city)}</span>
        <ContactButtons productId={r.id} compact />
      </div>
      <div className="flex items-center gap-2">
        <ComplaintButton productId={r.id} title={`${r.material} · ${r.seller.name}`} />
        <button type="button" aria-pressed={r.in_cart} disabled={pending} onClick={onToggle}
          className={`flex-1 text-[14px] font-bold h-10 rounded-[10px] ${r.in_cart ? "border-0 bg-primary text-white" : "border border-field bg-white text-ink"}`}>
          {r.in_cart ? t("added") : t("add")}
        </button>
      </div>
    </div>
  );
}

function Catalog() {
  const t = useTranslations("Buyer");
  const k = useTranslations("Catalog");
  const c = useTranslations("common");
  const city = useCityName();
  const { f, set, qs } = useFilters();
  const [mobileFilters, setMobileFilters] = useState(false);
  const { data, error, isLoading, isFetching } = useQuery({
    queryKey: ["catalog", qs],
    queryFn: () => api<CatalogPage>(`/api/catalog${qs ? `?${qs}` : ""}`),
    placeholderData: keepPreviousData,
  });
  const { cart, put, remove, clear } = useCart();
  const pendingId = put.isPending ? put.variables?.id : remove.isPending ? remove.variables : null;
  const toggle = (r: CatalogItem) => (r.in_cart ? remove.mutate(r.id) : put.mutate({ id: r.id, qty: 1 }));

  const chips = [
    ...f.city.map((v) => ({ label: city(v), drop: () => set({ city: f.city.filter((x) => x !== v) }) })),
    ...f.mat.map((v) => ({ label: v, drop: () => set({ mat: f.mat.filter((x) => x !== v) }) })),
    ...(f.w_min || f.w_max ? [{ label: `${t("w_from").split(" ")[0]} ${f.w_min || 0}–${f.w_max || "∞"}`, drop: () => set({ w_min: "", w_max: "" }) }] : []),
    ...(f.l_min || f.l_max ? [{ label: `${t("l_from").split(" ")[0]} ${f.l_min || 0}–${f.l_max || "∞"}`, drop: () => set({ l_min: "", l_max: "" }) }] : []),
    ...(f.t ? [{ label: `${t("thick")} ${f.t}`, drop: () => set({ t: "" }) }] : []),
    ...(f.q ? [{ label: `«${f.q}»`, drop: () => set({ q: "" }) }] : []),
  ];

  return (
    <div className="max-w-[1360px] w-full mx-auto p-4 sm:p-6 box-border flex flex-wrap gap-6 items-start">
      <div className="hidden md:block flex-[1_1_260px] max-w-[320px]"><Filters data={data} /></div>
      {mobileFilters && (
        <div className="md:hidden fixed inset-0 z-30 bg-bg overflow-y-auto p-4" role="dialog" aria-modal="true" aria-label={t("filters")}>
          <div className="flex justify-end mb-2"><button type="button" aria-label={c("close")} onClick={() => setMobileFilters(false)} className="w-10 h-10 rounded-[10px] border border-field bg-white flex items-center justify-center"><X size={18} aria-hidden /></button></div>
          <Filters data={data} onDone={() => setMobileFilters(false)} />
        </div>
      )}
      <main className="flex-[999_1_640px] min-w-0 flex flex-col gap-4">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <h1 className="m-0 text-[22px] sm:text-[26px] font-extrabold h-tight" aria-live="polite">{t("found")} <span className="text-primary tnum">{data?.total ?? "…"}</span></h1>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setMobileFilters(true)} className="md:hidden btn btn-secondary h-[42px] px-3 text-[14px]"><SlidersHorizontal size={18} aria-hidden />{k("filters_open")}</button>
            <label className="flex items-center gap-2 text-[14px] text-muted"><span className="hidden sm:inline">{t("sort")}</span>
              <select value={f.sort} onChange={(e) => set({ sort: e.target.value })} aria-label={t("sort")} className="text-[14px] h-[42px] px-[10px] border border-field rounded-[10px] bg-white text-ink">
                <option value="new">{t("s_new")}</option><option value="cheap">{t("s_cheap")}</option><option value="qty">{t("s_qty")}</option>
              </select>
            </label>
          </div>
        </div>
        {chips.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {chips.map((ch) => (
              <button key={ch.label} type="button" onClick={ch.drop} aria-label={`${t("remove")}: ${ch.label}`} className="flex items-center gap-[6px] text-[14px] font-semibold h-9 px-3 rounded-full border-0 bg-primary-soft text-primary-onsoft">
                {ch.label}<X size={14} strokeWidth={2.5} aria-hidden />
              </button>
            ))}
          </div>
        )}
        <ErrorBox error={error || put.error || remove.error} />
        {isLoading ? <Spinner /> : (
          <>
            <div className={`hidden md:block bg-white border border-line rounded-[16px] overflow-x-auto transition-opacity ${isFetching ? "opacity-70" : ""}`}>
              <table className="w-full min-w-[1040px] border-collapse text-[15px]">
                <thead>
                  <tr className="bg-thead text-text2 text-left text-[14px]">
                    <th scope="col" className="px-4 py-3 font-semibold">{t("material")}</th>
                    <th scope="col" className="p-3 font-semibold text-right">{t("size")}</th>
                    <th scope="col" className="p-3 font-semibold text-right">{t("qty")}</th>
                    <th scope="col" className="p-3 font-semibold text-right">{t("price")}</th>
                    <th scope="col" className="p-3 font-semibold">{t("city")}</th>
                    <th scope="col" className="p-3 font-semibold">{t("seller")}</th>
                    <th scope="col" className="p-3 font-semibold text-right">{t("contact")}</th>
                    <th scope="col" className="px-4 py-3 font-semibold text-right">{t("req_col")}</th>
                  </tr>
                </thead>
                <tbody>{data?.items.map((r) => <Row key={r.id} r={r} onToggle={() => toggle(r)} pending={pendingId === r.id} />)}</tbody>
              </table>
              {data?.items.length === 0 && <div className="px-6 py-12 text-center text-muted text-[15px]">{t("empty")}</div>}
            </div>
            <div className="md:hidden flex flex-col gap-[10px]">
              {data?.items.map((r) => <Card key={r.id} r={r} onToggle={() => toggle(r)} pending={pendingId === r.id} />)}
              {data?.items.length === 0 && <div className="px-6 py-12 text-center text-muted text-[15px]">{t("empty")}</div>}
            </div>
            {data && data.pages > 1 && (
              <nav aria-label={c("page", { p: data.page, n: data.pages })} className="flex items-center justify-center gap-3">
                <button type="button" disabled={data.page <= 1} onClick={() => { set({ page: data.page - 1 }); window.scrollTo(0, 0); }} className="btn btn-secondary h-10 px-4">{c("prev")}</button>
                <span className="text-[14px] text-muted tnum">{c("page", { p: data.page, n: data.pages })}</span>
                <button type="button" disabled={data.page >= data.pages} onClick={() => { set({ page: data.page + 1 }); window.scrollTo(0, 0); }} className="btn btn-secondary h-10 px-4">{c("next")}</button>
              </nav>
            )}
          </>
        )}
        {cart && cart.count > 0 && (
          <div className="sticky bottom-[84px] md:bottom-4 flex flex-wrap items-center gap-x-5 gap-y-3 bg-dark text-white rounded-[16px] py-[14px] pr-4 pl-[22px] shadow-[0_16px_40px_-12px_rgba(14,21,37,0.45)]">
            <ShoppingBasket size={22} className="text-accent" aria-hidden />
            <span className="flex-auto text-[15px]"><strong>{t("c_items", { n: cart.count })}</strong> <span className="text-dark-text">{t("c_sellers", { m: cart.sellers })} · {fmtNum(cart.total_kzt)} ₸</span></span>
            <button type="button" onClick={() => clear.mutate()} disabled={clear.isPending} className="text-[14px] font-semibold h-11 px-[14px] border border-text2 rounded-[10px] bg-transparent text-white">{t("clear")}</button>
            <Link href="/buyer/request" className="flex items-center h-11 px-[18px] rounded-[10px] bg-accent !text-ink text-[15px] font-bold">{t("checkout")}</Link>
          </div>
        )}
      </main>
    </div>
  );
}

export default function CatalogPageRoute() {
  return <BuyerShell middle={() => <SearchBox />}>{() => <Catalog />}</BuyerShell>;
}
