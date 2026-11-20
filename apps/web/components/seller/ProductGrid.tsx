"use client";

import { createColumnHelper, getCoreRowModel, getFilteredRowModel, useReactTable } from "@tanstack/react-table";
import { useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDown, ArrowUp, Check, Download, EyeOff, Loader2, Plus, Search, Trash2, Upload } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { ConfirmModal } from "@/components/ui/Modal";
import { Link, useRouter } from "@/i18n/navigation";
import { api, ApiError, download } from "@/lib/api/client";
import type { Product } from "@/lib/api/types";
import { fmtMm, fmtNum, swatch } from "@/lib/format";
import { clean, edgeVal, FIELDS, isEdge, NUMERIC, parseNum, REQUIRED, validate, type Field } from "./validation";

type Vals = Record<Field, string>;
interface Row {
  key: string;
  id?: string;
  vals: Vals;
  errs: Partial<Record<Field, string>>;
  dirty: Set<Field>;
  version: number;
  hidden?: boolean;
}

let tmpSeq = 0;
const newKey = () => `tmp-${Date.now().toString(36)}-${tmpSeq++}`;

function fromProduct(p: Product, locale: string): Row {
  const n = (v: string) => fmtMm(v, locale);
  return {
    key: p.id, id: p.id, version: 0, dirty: new Set(), errs: {}, hidden: p.is_hidden,
    vals: {
      material: p.material, width_mm: n(p.width_mm), length_mm: n(p.length_mm), qty: String(p.qty),
      edge_l1: p.edge_l1 ? "1" : "", edge_l2: p.edge_l2 ? "1" : "", edge_w1: p.edge_w1 ? "1" : "", edge_w2: p.edge_w2 ? "1" : "",
      note: p.note,
    },
  };
}

type SaveState = "saved" | "saving" | "error";
const ch = createColumnHelper<Row>();

export function ProductGrid({ initial }: { initial: Product[] }) {
  const t = useTranslations("Seller");
  const x = useTranslations("SellerX");
  const cellT = useTranslations("cell");
  const c = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();

  const [rows, setRows] = useState<Row[]>(() => initial.map((p) => fromProduct(p, locale)));
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const deletesRef = useRef<Set<string>>(new Set());
  const [save, setSave] = useState<SaveState>("saved");
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ f: Field; desc: boolean } | null>(null);
  const [confirmDel, setConfirmDel] = useState<Row | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const again = useRef(false);
  const editStart = useRef<string>("");

  // ---------------- saving ----------------
  const flush = useCallback(async () => {
    if (inFlight.current) { again.current = true; return; }
    const snapshot = rowsRef.current;
    const upsert: Record<string, string>[] = [];
    const sent = new Map<string, number>();
    for (const r of snapshot) {
      if (!r.dirty.size) continue;
      if (r.id) {
        const payload: Record<string, string> = { id: r.id };
        let any = false;
        for (const f of r.dirty) if (!r.errs[f]) { payload[f] = clean(f, r.vals[f]); any = true; }
        if (any) { upsert.push(payload); sent.set(r.key, r.version); }
      } else if (REQUIRED.every((f) => !r.errs[f] && r.vals[f].trim()) && !r.errs.note) {
        const payload: Record<string, string> = { tmp_id: r.key };
        for (const f of FIELDS) payload[f] = clean(f, r.vals[f]);
        upsert.push(payload);
        sent.set(r.key, r.version);
      }
    }
    const del = [...deletesRef.current];
    if (!upsert.length && !del.length) { setSave("saved"); return; }
    inFlight.current = true;
    setSave("saving");
    try {
      const res = await api<{ saved: { tmp_id: string | null; id: string }[]; deleted: string[]; errors: { tmp_id: string | null; id: string | null; errors: Record<string, string> }[] }>(
        "/api/seller/products/bulk", { method: "PATCH", json: { upsert, delete: del } });
      del.forEach((d) => deletesRef.current.delete(d));
      const idByTmp = new Map(res.saved.filter((s) => s.tmp_id).map((s) => [s.tmp_id!, s.id]));
      const errBy = new Map(res.errors.map((e) => [e.tmp_id ?? e.id ?? "", e.errors]));
      setRows((cur) => cur.map((r) => {
        const v = sent.get(r.key);
        if (v === undefined) return r;
        const id = r.id ?? idByTmp.get(r.key);
        const serverErr = errBy.get(r.key) ?? (r.id ? errBy.get(r.id) : undefined);
        const unchanged = r.version === v;
        return { ...r, id, errs: serverErr ? { ...r.errs, ...serverErr } : r.errs, dirty: unchanged && !serverErr ? new Set() : r.dirty };
      }));
      // rows deleted locally while their creation was in flight
      for (const [tmp, id] of idByTmp) if (!rowsRef.current.some((r) => r.key === tmp)) deletesRef.current.add(id);
      setSave("saved");
    } catch (e) {
      if (e instanceof ApiError && e.code === "access_expired") { await qc.invalidateQueries({ queryKey: ["me"] }); router.replace("/subscribe"); return; }
      if (e instanceof ApiError && e.status === 404) {
        const fresh = await api<Product[]>("/api/seller/products");
        setRows(fresh.map((p) => fromProduct(p, locale)));
        deletesRef.current.clear();
        setSave("saved");
      } else setSave("error");
    } finally {
      inFlight.current = false;
      if (again.current) { again.current = false; schedule(); }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void flush(), 800);
  }, [flush]);

  // flush on leave
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (rowsRef.current.some((r) => r.dirty.size && Object.keys(r.errs).length === 0) || deletesRef.current.size) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", h);
    return () => { window.removeEventListener("beforeunload", h); if (timer.current) { clearTimeout(timer.current); void flush(); } };
  }, [flush]);

  // ---------------- editing ----------------
  function setCells(updates: { key: string; f: Field; v: string }[], newRows: Row[] = []) {
    setRows((cur) => {
      const map = new Map([...cur, ...newRows].map((r) => [r.key, r]));
      for (const u of updates) {
        const r = map.get(u.key);
        if (!r) continue;
        const vals = { ...r.vals, [u.f]: isEdge(u.f) ? edgeVal(u.v) : u.v };
        const err = validate(u.f, u.v);
        const errs = { ...r.errs };
        if (err) errs[u.f] = err; else delete errs[u.f];
        const dirty = new Set(r.dirty); dirty.add(u.f);
        map.set(u.key, { ...r, vals, errs, dirty, version: r.version + 1 });
      }
      return [...cur.map((r) => map.get(r.key)!), ...newRows.map((r) => map.get(r.key)!)];
    });
    schedule();
  }

  function blankRow(): Row {
    const vals: Vals = { material: "", width_mm: "", length_mm: "", qty: "1", edge_l1: "", edge_l2: "", edge_w1: "", edge_w2: "", note: "" };
    const errs: Row["errs"] = {};
    for (const f of FIELDS) { const e = validate(f, vals[f]); if (e) errs[f] = e; }
    return { key: newKey(), vals, errs, dirty: new Set(FIELDS), version: 1 };
  }

  function addRow(focus = true) {
    const r = blankRow();
    setRows((cur) => [...cur, r]);
    if (focus) setTimeout(() => focusCell(r.key, 0), 0);
    return r;
  }

  function removeRow(r: Row) {
    setRows((cur) => cur.filter((x) => x.key !== r.key));
    if (r.id) { deletesRef.current.add(r.id); schedule(); }
  }

  // ---------------- table model (TanStack) ----------------
  const labels: Record<Field, string> = {
    material: t("c_mat"), width_mm: t("c_w"), length_mm: t("c_l"), qty: t("c_q"),
    edge_l1: "L1", edge_l2: "L2", edge_w1: "W1", edge_w2: "W2", note: t("c_note"),
  };
  const columns = useMemo(() => FIELDS.map((f) => ch.accessor((r) => r.vals[f], { id: f })), []);
  const table = useReactTable({
    data: rows,
    columns,
    getRowId: (r) => r.key,
    state: { globalFilter: search },
    globalFilterFn: (row, _col, q: string) => {
      const s = q.trim().toLowerCase();
      if (!s) return true;
      const r = row.original;
      return !r.id && !r.vals.material ? true : (r.vals.material + " " + r.vals.note).toLowerCase().includes(s);
    },
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
  });
  const visible = table.getRowModel().rows.map((r) => r.original);

  function sortBy(f: Field) {
    const desc = sort?.f === f ? !sort.desc : false;
    setSort({ f, desc });
    setRows((cur) => [...cur].sort((a, b) => {
      const av = a.vals[f], bv = b.vals[f];
      const cmp = NUMERIC.includes(f) ? (parseNum(av) ?? -Infinity) - (parseNum(bv) ?? -Infinity) : av.localeCompare(bv, locale);
      return desc ? -cmp : cmp;
    }));
  }

  // ---------------- keyboard ----------------
  function focusCell(key: string, col: number) {
    const el = document.querySelector<HTMLInputElement>(`input[data-row="${CSS.escape(key)}"][data-col="${col}"]`);
    el?.focus();
    if (el?.type !== "checkbox") el?.select();
  }
  function move(rowIdx: number, col: number, dr: number, dc: number) {
    let r = rowIdx, cc = col + dc;
    const last = FIELDS.length - 1;
    if (cc > last) { cc = 0; r += 1; }
    if (cc < 0) { cc = last; r -= 1; }
    r += dr;
    const target = visible[r];
    if (target) focusCell(target.key, cc);
    return !!target;
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>, row: Row, rowIdx: number, col: number) {
    const el = e.currentTarget;
    const box = el.type === "checkbox";
    if (e.key === "Tab") {
      const ok = move(rowIdx, col, 0, e.shiftKey ? -1 : 1);
      if (ok) e.preventDefault();
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (!move(rowIdx, col, 1, 0)) { const r = addRow(false); setTimeout(() => focusCell(r.key, col), 0); }
    } else if (e.key === "Escape") {
      e.preventDefault();
      const f = FIELDS[col]!;
      if (row.vals[f] !== editStart.current) setCells([{ key: row.key, f, v: editStart.current }]);
      el.select();
    } else if (e.key === "ArrowDown") { e.preventDefault(); move(rowIdx, col, 1, 0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(rowIdx, col, -1, 0); }
    else if (e.key === "ArrowLeft" && (box || (el.selectionStart === 0 && el.selectionEnd === 0))) { e.preventDefault(); move(rowIdx, col, 0, -1); }
    else if (e.key === "ArrowRight" && (box || el.selectionStart === el.value.length)) { e.preventDefault(); move(rowIdx, col, 0, 1); }
  }

  /** Ctrl+V of a TSV block from Excel / Google Sheets */
  function onPaste(e: ClipboardEvent<HTMLInputElement>, rowIdx: number, col: number) {
    const text = e.clipboardData.getData("text/plain");
    if (!text.includes("\t") && !/\r?\n./.test(text)) return; // single value: normal paste
    e.preventDefault();
    const lines = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map((l) => l.split("\t"));
    const updates: { key: string; f: Field; v: string }[] = [];
    const created: Row[] = [];
    lines.forEach((cells, i) => {
      let target = visible[rowIdx + i];
      if (!target) { target = blankRow(); created.push(target); }
      cells.forEach((v, j) => {
        const f = FIELDS[col + j];
        if (f) updates.push({ key: target!.key, f, v: v.trim() });
      });
    });
    setCells(updates, created);
    setToast(x("pasted", { n: lines.length }));
    setTimeout(() => setToast(null), 2500);
  }

  // ---------------- totals ----------------
  let qty = 0, area = 0;
  for (const r of rows) {
    const q = parseNum(r.vals.qty) ?? 0;
    qty += q;
    area += ((parseNum(r.vals.width_mm) ?? 0) * (parseNum(r.vals.length_mm) ?? 0) * q) / 1e6;
  }
  const hasErrors = rows.some((r) => Object.keys(r.errs).length > 0 && (r.id || r.vals.material));

  const status = save === "saving" ? (
    <span className="text-[13px] text-muted flex items-center gap-[6px]"><Loader2 size={16} className="animate-spin" aria-hidden />{x("saving")}</span>
  ) : save === "error" ? (
    <button type="button" onClick={() => void flush()} className="text-[13px] font-semibold text-[#B42318] bg-transparent border-0 p-0 flex items-center gap-[6px]"><AlertTriangle size={16} aria-hidden />{x("save_error")}</button>
  ) : hasErrors ? (
    <span className="text-[13px] text-accent-on flex items-center gap-[6px]"><AlertTriangle size={16} aria-hidden />{x("has_errors")}</span>
  ) : (
    <span className="text-[13px] text-muted flex items-center gap-[6px]"><Check size={16} strokeWidth={2.5} className="text-success-icon" aria-hidden />{t("saved")}</span>
  );

  const thBase = "px-[10px] py-[10px] font-semibold";
  const head: { f: Field; cls: string }[] = [
    { f: "material", cls: "min-w-[210px]" }, { f: "width_mm", cls: "text-right w-[100px]" }, { f: "length_mm", cls: "text-right w-[100px]" },
    { f: "qty", cls: "text-right w-[84px]" },
    { f: "edge_l1", cls: "text-center w-[52px]" }, { f: "edge_l2", cls: "text-center w-[52px]" },
    { f: "edge_w1", cls: "text-center w-[52px]" }, { f: "edge_w2", cls: "text-center w-[52px]" },
    { f: "note", cls: "min-w-[200px]" },
  ];

  return (
    <>
      <div className="flex flex-wrap justify-between items-end gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("title")}</h1>
          <span className="text-[15px] text-muted">{t("sub")}</span>
        </div>
        <div className="flex flex-wrap gap-[10px]">
          <Link href="/seller/products/import" className="btn btn-secondary h-11 px-4 text-[15px]"><Upload size={18} className="text-success-icon" aria-hidden />{t("import")}</Link>
          <button type="button" onClick={() => void download("/api/seller/products/export.xlsx")} className="btn btn-secondary h-11 px-4 text-[15px]"><Download size={18} aria-hidden />{t("export")}</button>
          <button type="button" onClick={() => addRow()} className="btn btn-primary h-11 px-[18px] text-[15px]"><Plus size={18} strokeWidth={2.5} aria-hidden />{t("add")}</button>
        </div>
      </div>

      <div className="bg-white border border-line rounded-[16px] overflow-hidden">
        <div className="flex flex-wrap items-center gap-[10px] px-4 py-[14px] border-b border-line">
          <label className="flex-[1_1_260px] flex items-center gap-2 h-[42px] px-3 border border-field rounded-[10px] text-muted">
            <Search size={18} aria-hidden />
            <span className="sr-only">{t("search")}</span>
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("search_ph")} className="text-[14px] border-0 outline-none flex-1 min-w-0 bg-transparent text-ink" />
          </label>
          <span aria-live="polite">{status}</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[980px] border-collapse text-[14px]">
            <thead>
              <tr className="bg-thead text-text2 text-left">
                <th scope="col" className="w-11 py-[10px] pl-4 pr-2 font-semibold text-muted">№</th>
                {head.map(({ f, cls }) => (
                  <th key={f} scope="col" className={`${thBase} ${cls}`} aria-sort={sort?.f === f ? (sort.desc ? "descending" : "ascending") : undefined}>
                    <button type="button" onClick={() => sortBy(f)} aria-label={x("sort_by", { c: isEdge(f) ? `${t("c_edge")} ${labels[f]}` : labels[f] })}
                      title={isEdge(f) ? t(f === "edge_l1" || f === "edge_l2" ? "edge_long" : "edge_short") : undefined}
                      className={`inline-flex items-center gap-1 bg-transparent border-0 p-0 font-semibold text-text2 ${cls.includes("text-right") ? "flex-row-reverse" : ""}`}>
                      {labels[f]}
                      {sort?.f === f && (sort.desc ? <ArrowDown size={14} aria-hidden /> : <ArrowUp size={14} aria-hidden />)}
                    </button>
                  </th>
                ))}
                <th scope="col" className="w-[52px]"><span className="sr-only">{t("actions")}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r, ri) => (
                <tr key={r.key} className="border-t border-divider">
                  <td className="py-1 pl-4 pr-2 text-muted tnum">{rows.indexOf(r) + 1}</td>
                  {FIELDS.map((f, ci) => {
                    const err = r.errs[f];
                    const showErr = err && (r.id || r.vals.material || r.dirty.has(f) && r.vals[f] !== "");
                    if (isEdge(f)) {
                      return (
                        <td key={f} className="p-1 text-center">
                          <input type="checkbox" className="w-[18px] h-[18px] m-0 accent-primary align-middle" data-row={r.key} data-col={ci}
                            aria-label={`${t("c_edge")} ${labels[f]}, ${ri + 1}`} checked={r.vals[f] === "1"}
                            onChange={(e) => setCells([{ key: r.key, f, v: e.target.checked ? "1" : "" }])}
                            onKeyDown={(e) => onKey(e, r, ri, ci)} onPaste={(e) => onPaste(e, ri, ci)} />
                        </td>
                      );
                    }
                    const input = (
                      <input
                        className={`cell ${NUMERIC.includes(f) ? "num" : ""} ${showErr ? "bad" : ""}`}
                        data-row={r.key}
                        data-col={ci}
                        inputMode={NUMERIC.includes(f) ? "decimal" : undefined}
                        aria-label={`${labels[f]}, ${ri + 1}`}
                        aria-invalid={showErr ? true : undefined}
                        title={showErr ? cellT(err) : undefined}
                        value={r.vals[f]}
                        placeholder={f === "note" ? "—" : undefined}
                        maxLength={f === "note" ? 500 : f === "material" ? 120 : 80}
                        onFocus={(e) => { editStart.current = e.currentTarget.value; }}
                        onChange={(e) => setCells([{ key: r.key, f, v: e.target.value }])}
                        onKeyDown={(e) => onKey(e, r, ri, ci)}
                        onPaste={(e) => onPaste(e, ri, ci)}
                      />
                    );
                    return (
                      <td key={f} className="p-1">
                        {f === "material" ? (
                          <span className="flex items-center gap-[6px] pl-[6px]">
                            <span className="w-[14px] h-[14px] rounded-[4px] flex-none" style={{ background: swatch(r.vals.material) }} />
                            {input}
                            {r.hidden && <span title={x("hidden")} className="text-accent-on flex-none"><EyeOff size={16} aria-label={x("hidden")} /></span>}
                          </span>
                        ) : input}
                      </td>
                    );
                  })}
                  <td className="py-1 px-2">
                    <button type="button" aria-label={`${t("del")} ${ri + 1}`}
                      onClick={() => (r.id || r.vals.material.trim() ? setConfirmDel(r) : removeRow(r))}
                      className="w-9 h-9 border-0 rounded-[8px] bg-transparent text-faint hover:bg-chip hover:text-ink flex items-center justify-center">
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={11} className="px-4 py-8 text-center text-muted text-[15px]">{x("empty")}</td></tr>
              )}
              <tr className="border-t border-divider">
                <td colSpan={11} className="px-3 py-[6px]">
                  <button type="button" onClick={() => addRow()} className="flex items-center gap-2 text-[14px] font-semibold text-primary bg-transparent border-0 h-10 px-[6px]">
                    <Plus size={16} strokeWidth={2.5} aria-hidden />{t("add_inline")}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap gap-x-8 gap-y-3 items-center px-5 py-4 border-t border-line bg-thead">
          <span className="text-[14px] text-muted">{t("tot_rows")} <strong className="text-ink text-[16px] tnum">{rows.length}</strong></span>
          <span className="text-[14px] text-muted">{t("tot_qty")} <strong className="text-ink text-[16px] tnum">{fmtNum(qty)}</strong></span>
          <span className="text-[14px] text-muted">{t("tot_area")} <strong className="text-ink text-[16px] tnum">{locale === "en" ? area.toFixed(1) : area.toFixed(1).replace(".", ",")} м²</strong></span>
          <div className="flex-1" />
          <span className="text-[13px] text-muted">{t("hint")}</span>
        </div>
      </div>

      {toast && <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-dark text-white text-[14px] font-semibold px-4 py-3 rounded-[12px] shadow-lg z-40">{toast}</div>}

      <ConfirmModal
        open={!!confirmDel}
        title={x("confirm_delete", { m: confirmDel?.vals.material || "—" })}
        text={x("confirm_delete_p")}
        confirm={c("delete")}
        cancel={c("cancel")}
        danger
        onConfirm={() => confirmDel && removeRow(confirmDel)}
        onClose={() => setConfirmDel(null)}
      />
    </>
  );
}
