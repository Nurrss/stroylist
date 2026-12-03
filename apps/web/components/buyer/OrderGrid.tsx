"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Download, Loader2, Plus, Save, Send, Trash2 } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { edgeVal, parseNum, validate } from "@/components/seller/validation";
import { Modal } from "@/components/ui/Modal";
import { ErrorBox } from "@/components/ui/States";
import { useRouter } from "@/i18n/navigation";
import { api, ApiError, download } from "@/lib/api/client";
import { EDGE_KEYS, type Center, type OrderDraft, type OrderLine } from "@/lib/api/types";
import { fmtMm, fmtNum } from "@/lib/format";

/** Columns as on the customer's paper form: Длина, Ширина, Кол-во, L1, L2, W1, W2 */
const COLS = ["length_mm", "width_mm", "qty", ...EDGE_KEYS] as const;
type Col = (typeof COLS)[number];
const NUM: Col[] = ["length_mm", "width_mm", "qty"];
const isEdgeCol = (c: Col) => !NUM.includes(c);
const EDGE_LABEL: Record<string, string> = { edge_l1: "L1", edge_l2: "L2", edge_w1: "W1", edge_w2: "W2" };
const MIN_ROWS = 5;

type Row = { key: string } & Record<Col, string>;
let seq = 0;
const blank = (): Row => ({ key: `r${seq++}`, length_mm: "", width_mm: "", qty: "", edge_l1: "", edge_l2: "", edge_w1: "", edge_w2: "" });
const isBlank = (r: Row) => !r.length_mm.trim() && !r.width_mm.trim() && !r.qty.trim();
const cellErr = (r: Row, c: Col) => (isEdgeCol(c) || isBlank(r) ? null : validate(c, r[c]));
const pad = (rows: Row[]) => [...rows, ...Array.from({ length: Math.max(0, MIN_ROWS - rows.length) }, blank)];
const num = (v: string) => v.replace(/[\s ]/g, "").replace(",", ".");

function fromDraft(d: OrderDraft, locale: string): Row[] {
  return pad(d.lines.map((l) => ({
    key: `r${seq++}`, length_mm: fmtMm(l.length_mm, locale), width_mm: fmtMm(l.width_mm, locale), qty: String(l.qty),
    edge_l1: l.edge_l1 ? "1" : "", edge_l2: l.edge_l2 ? "1" : "", edge_w1: l.edge_w1 ? "1" : "", edge_w2: l.edge_w2 ? "1" : "",
  })));
}

function toLines(rows: Row[]): OrderLine[] {
  return rows.filter((r) => !isBlank(r)).map((r) => ({
    length_mm: num(r.length_mm), width_mm: num(r.width_mm), qty: Number(num(r.qty)),
    edge_l1: r.edge_l1 === "1", edge_l2: r.edge_l2 === "1", edge_w1: r.edge_w1 === "1", edge_w2: r.edge_w2 === "1",
  }));
}

/** Choose a city, then the ЛДСП центр in it */
function SendModal({ open, onClose, onSend, busy, summary, error }: {
  open: boolean; onClose: () => void; onSend: (c: Center) => void; busy: boolean; summary: string; error: unknown;
}) {
  const t = useTranslations("Order");
  const c = useTranslations("common");
  const centers = useQuery({ queryKey: ["centers"], queryFn: () => api<Center[]>("/api/buyer/centers"), enabled: open });
  const cities = useMemo(() => [...new Set((centers.data ?? []).map((x) => x.city))].sort((a, b) => a.localeCompare(b)), [centers.data]);
  const [city, setCity] = useState("");
  const [pick, setPick] = useState<string | null>(null);
  const inCity = (centers.data ?? []).filter((x) => x.city === city);
  const chosen = inCity.find((x) => x.id === pick) ?? null;
  return (
    <Modal open={open} onClose={onClose} title={t("m_title")} closeLabel={c("close")}>
      <span className="text-[14px] text-muted -mt-2">{summary}</span>
      <ErrorBox error={centers.error || error} />
      <label className="flex flex-col gap-[6px] text-[14px] font-semibold">{t("m_city")}
        <select value={city} onChange={(e) => { setCity(e.target.value); setPick(null); }}
          className="h-11 px-3 border border-field rounded-[10px] bg-white text-[15px] font-normal">
          <option value="">{t("m_pick_city")}</option>
          {cities.map((x) => <option key={x} value={x}>{x}</option>)}
        </select>
      </label>
      {city && (
        <fieldset className="m-0 p-0 border-0 flex flex-col gap-2">
          <legend className="text-[14px] font-semibold mb-[6px]">{t("m_center")}</legend>
          {inCity.length === 0 ? <span className="text-[14px] text-muted">{t("m_none")}</span> : inCity.map((x) => (
            <label key={x.id} className={`flex items-center gap-3 px-4 h-12 rounded-[10px] cursor-pointer text-[15px] font-semibold ${pick === x.id ? "border-2 border-primary bg-primary-soft" : "border border-field"}`}>
              <input type="radio" name="center" value={x.id} checked={pick === x.id} onChange={() => setPick(x.id)} className="w-[18px] h-[18px] m-0 accent-primary" />
              {x.name}
            </label>
          ))}
        </fieldset>
      )}
      <div className="flex flex-wrap justify-end gap-[10px]">
        <button type="button" className="btn btn-secondary h-11 px-4 text-[15px]" onClick={onClose}>{c("cancel")}</button>
        <button type="button" className="btn btn-primary h-11 px-5 text-[15px]" disabled={!chosen || busy} onClick={() => chosen && onSend(chosen)}>
          {busy ? <Loader2 size={18} className="animate-spin" aria-hidden /> : <Send size={18} aria-hidden />}{t("m_send")}
        </button>
      </div>
    </Modal>
  );
}

export function OrderGrid({ initial }: { initial: OrderDraft }) {
  const t = useTranslations("Order");
  const cellT = useTranslations("cell");
  const locale = useLocale();
  const router = useRouter();
  const qc = useQueryClient();
  const [rows, setRows] = useState<Row[]>(() => fromDraft(initial, locale));
  const [comment, setComment] = useState(initial.comment);
  const [dirty, setDirty] = useState(false);
  const [showErrs, setShowErrs] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [sendOpen, setSendOpen] = useState(false);
  const editStart = useRef("");

  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const errors = rows.some((r) => COLS.some((c) => cellErr(r, c)));
  const lines = toLines(rows);

  const saveM = useMutation({
    mutationFn: () => api<OrderDraft>("/api/buyer/order", { method: "PUT", json: { lines: toLines(rows), comment } }),
    onSuccess: (d) => { qc.setQueryData(["order"], d); setDirty(false); },
  });
  const sendM = useMutation({
    mutationFn: (center: Center) => api<{ id: string }>("/api/buyer/order/submit", { json: { seller_id: center.id } }),
    onSuccess: (_r, center) => {
      void qc.invalidateQueries({ queryKey: ["order"] });
      void qc.invalidateQueries({ queryKey: ["buyer-requests"] });
      router.push(`/buyer/requests?sent_to=${encodeURIComponent(center.name)}`);
    },
    onError: (e) => { if (e instanceof ApiError && e.status === 404) void qc.invalidateQueries({ queryKey: ["centers"] }); },
  });

  function check(): boolean {
    setShowErrs(true);
    if (errors) { setMsg(t("has_errors")); return false; }
    setMsg(null);
    return true;
  }
  async function save() {
    if (check()) await saveM.mutateAsync().catch(() => undefined);
  }
  async function exportXlsx() {
    if (!check()) return;
    if (!lines.length) { setMsg(t("need_line")); return; }
    if (dirty) { try { await saveM.mutateAsync(); } catch { return; } }
    await download("/api/buyer/order/export.xlsx");
  }
  async function openSend() {
    if (!check()) return;
    if (!lines.length) { setMsg(t("need_line")); return; }
    if (dirty) { try { await saveM.mutateAsync(); } catch { return; } }
    setSendOpen(true);
  }

  // ---------------- editing ----------------
  function setCells(updates: { key: string; c: Col; v: string }[], extra: Row[] = []) {
    setRows((cur) => {
      const map = new Map([...cur, ...extra].map((r) => [r.key, r]));
      for (const u of updates) {
        const r = map.get(u.key);
        if (r) map.set(u.key, { ...r, [u.c]: isEdgeCol(u.c) ? edgeVal(u.v) : u.v });
      }
      return [...cur, ...extra].map((r) => map.get(r.key)!);
    });
    setDirty(true);
  }
  function addRow(focusCol: number | null = 0) {
    const r = blank();
    setRows((cur) => [...cur, r]);
    if (focusCol !== null) setTimeout(() => focusCell(r.key, focusCol), 0);
  }
  function removeRow(key: string) {
    setRows((cur) => pad(cur.filter((r) => r.key !== key)));
    setDirty(true);
  }

  // ---------------- keyboard (как в Excel) ----------------
  function focusCell(key: string, col: number) {
    const el = document.querySelector<HTMLInputElement>(`input[data-row="${CSS.escape(key)}"][data-col="${col}"]`);
    el?.focus();
    if (el?.type !== "checkbox") el?.select();
  }
  function move(ri: number, col: number, dr: number, dc: number) {
    let r = ri, c = col + dc;
    if (c >= COLS.length) { c = 0; r += 1; }
    if (c < 0) { c = COLS.length - 1; r -= 1; }
    r += dr;
    const target = rows[r];
    if (target) focusCell(target.key, c);
    return !!target;
  }
  function onKey(e: KeyboardEvent<HTMLInputElement>, row: Row, ri: number, col: number) {
    const el = e.currentTarget;
    const box = el.type === "checkbox";
    if (e.key === "Tab") { if (move(ri, col, 0, e.shiftKey ? -1 : 1)) e.preventDefault(); }
    else if (e.key === "Enter") { e.preventDefault(); if (!move(ri, col, 1, 0)) addRow(col); }
    else if (e.key === "Escape") {
      e.preventDefault();
      const c = COLS[col]!;
      if (row[c] !== editStart.current) setCells([{ key: row.key, c, v: editStart.current }]);
    }
    else if (e.key === "ArrowDown") { e.preventDefault(); move(ri, col, 1, 0); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(ri, col, -1, 0); }
    else if (e.key === "ArrowLeft" && (box || (el.selectionStart === 0 && el.selectionEnd === 0))) { e.preventDefault(); move(ri, col, 0, -1); }
    else if (e.key === "ArrowRight" && (box || el.selectionStart === el.value.length)) { e.preventDefault(); move(ri, col, 0, 1); }
  }
  /** Ctrl+V of a block copied from Excel / Google Sheets */
  function onPaste(e: ClipboardEvent<HTMLInputElement>, ri: number, col: number) {
    const text = e.clipboardData.getData("text/plain");
    if (!text.includes("\t") && !/\r?\n./.test(text)) return;
    e.preventDefault();
    const grid = text.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map((l) => l.split("\t"));
    const updates: { key: string; c: Col; v: string }[] = [];
    const created: Row[] = [];
    grid.forEach((cells, i) => {
      let target = rows[ri + i];
      if (!target) { target = blank(); created.push(target); }
      cells.forEach((v, j) => { const c = COLS[col + j]; if (c) updates.push({ key: target!.key, c, v: v.trim() }); });
    });
    setCells(updates, created);
    setMsg(t("pasted", { n: grid.length }));
  }

  // ---------------- totals ----------------
  let qty = 0, area = 0;
  for (const l of lines) {
    const q = Number.isFinite(l.qty) ? l.qty : 0;
    qty += q;
    area += ((parseNum(l.length_mm) ?? 0) * (parseNum(l.width_mm) ?? 0) * q) / 1e6;
  }

  const labels: Record<Col, string> = { length_mm: t("c_len"), width_mm: t("c_wid"), qty: t("c_qty"), ...EDGE_LABEL } as Record<Col, string>;
  const status = saveM.isPending ? (
    <span className="text-[13px] text-muted flex items-center gap-[6px]"><Loader2 size={16} className="animate-spin" aria-hidden />{t("saving")}</span>
  ) : dirty ? (
    <span className="text-[13px] text-accent-on flex items-center gap-[6px]"><AlertTriangle size={16} aria-hidden />{t("unsaved")}</span>
  ) : (
    <span className="text-[13px] text-muted flex items-center gap-[6px]"><Check size={16} strokeWidth={2.5} className="text-success-icon" aria-hidden />{t("saved")}</span>
  );

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] font-extrabold h-tight">{t("title")}</h1>
        <span className="text-[15px] text-muted">{t("sub")}</span>
        <span className="text-[14px] text-text2">{t("edge_hint")}</span>
      </div>
      <ErrorBox error={saveM.error} />

      <div className="bg-white border border-line rounded-[16px] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-[10px] px-4 py-3 border-b border-line">
          <span aria-live="polite">{status}</span>
          {msg && <span role="status" className={`text-[13px] font-semibold ${msg === t("has_errors") || msg === t("need_line") ? "text-[#B42318]" : "text-muted"}`}>{msg}</span>}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-[14px]">
            <thead>
              <tr className="bg-thead text-text2 text-left">
                <th scope="col" className="w-11 py-[10px] pl-4 pr-2 font-semibold text-muted">№</th>
                {COLS.map((c) => (
                  <th key={c} scope="col" title={isEdgeCol(c) ? `${t("c_edge")} ${labels[c]}` : undefined}
                    className={`px-[10px] py-[10px] font-semibold ${isEdgeCol(c) ? "text-center w-[60px]" : "text-right w-[130px]"}`}>{labels[c]}</th>
                ))}
                <th scope="col" className="w-[52px]"><span className="sr-only">{t("del", { n: "" })}</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={r.key} className="border-t border-divider">
                  <td className="py-1 pl-4 pr-2 text-muted tnum">{ri + 1}</td>
                  {COLS.map((c, ci) => {
                    if (isEdgeCol(c)) {
                      return (
                        <td key={c} className="p-1 text-center">
                          <input type="checkbox" className="w-[18px] h-[18px] m-0 accent-primary align-middle" data-row={r.key} data-col={ci}
                            aria-label={`${t("c_edge")} ${labels[c]}, ${ri + 1}`} checked={r[c] === "1"}
                            onChange={(e) => setCells([{ key: r.key, c, v: e.target.checked ? "1" : "" }])}
                            onKeyDown={(e) => onKey(e, r, ri, ci)} onPaste={(e) => onPaste(e, ri, ci)} />
                        </td>
                      );
                    }
                    const err = cellErr(r, c);
                    const bad = !!err && (showErrs || r[c].trim() !== "");
                    return (
                      <td key={c} className="p-1">
                        <input className={`cell num ${bad ? "bad" : ""}`} data-row={r.key} data-col={ci} inputMode={c === "qty" ? "numeric" : "decimal"}
                          aria-label={`${labels[c]}, ${ri + 1}`} aria-invalid={bad || undefined} title={bad && err ? cellT(err) : undefined}
                          value={r[c]} maxLength={12}
                          onFocus={(e) => { editStart.current = e.currentTarget.value; }}
                          onChange={(e) => setCells([{ key: r.key, c, v: e.target.value }])}
                          onKeyDown={(e) => onKey(e, r, ri, ci)} onPaste={(e) => onPaste(e, ri, ci)} />
                      </td>
                    );
                  })}
                  <td className="py-1 px-2">
                    <button type="button" aria-label={t("del", { n: ri + 1 })} onClick={() => removeRow(r.key)}
                      className="w-9 h-9 border-0 rounded-[8px] bg-transparent text-faint hover:bg-chip hover:text-ink flex items-center justify-center">
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="border-t border-divider">
                <td colSpan={COLS.length + 2} className="px-3 py-[6px]">
                  <button type="button" onClick={() => addRow()} className="flex items-center gap-2 text-[14px] font-semibold text-primary bg-transparent border-0 h-10 px-[6px]">
                    <Plus size={16} strokeWidth={2.5} aria-hidden />{t("add")}
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap gap-x-8 gap-y-3 items-center px-5 py-4 border-t border-line bg-thead">
          <span className="text-[14px] text-muted">{t("tot_rows")} <strong className="text-ink text-[16px] tnum">{lines.length}</strong></span>
          <span className="text-[14px] text-muted">{t("tot_qty")} <strong className="text-ink text-[16px] tnum">{fmtNum(qty)}</strong></span>
          <span className="text-[14px] text-muted">{t("tot_area")} <strong className="text-ink text-[16px] tnum">{locale === "en" ? area.toFixed(2) : area.toFixed(2).replace(".", ",")} м²</strong></span>
          <div className="flex-1" />
          <span className="text-[13px] text-muted">{t("hint")}</span>
        </div>
      </div>

      <label className="flex flex-col gap-[6px] text-[14px] font-semibold">{t("comment")}
        <textarea rows={3} maxLength={2000} value={comment} onChange={(e) => { setComment(e.target.value); setDirty(true); }} placeholder={t("comment_ph")}
          className="font-normal text-[15px] px-[14px] py-3 border border-field rounded-[10px] resize-y" />
      </label>

      <div className="flex flex-wrap justify-end gap-3">
        <button type="button" onClick={() => void exportXlsx()} disabled={saveM.isPending} className="btn btn-secondary h-[50px] px-6 text-[16px] !font-bold rounded-[12px]">
          <Download size={18} aria-hidden />{t("xlsx")}
        </button>
        <button type="button" onClick={() => void save()} disabled={saveM.isPending} className="btn btn-secondary h-[50px] px-6 text-[16px] !font-bold rounded-[12px]">
          <Save size={18} aria-hidden />{t("save")}
        </button>
        <button type="button" onClick={() => void openSend()} disabled={saveM.isPending || sendM.isPending} className="btn btn-primary h-[50px] px-6 text-[16px] !font-bold rounded-[12px]">
          <Send size={18} aria-hidden />{t("send")}
        </button>
      </div>

      <SendModal open={sendOpen} onClose={() => { setSendOpen(false); sendM.reset(); }} busy={sendM.isPending} error={sendM.error}
        summary={t("m_lines", { n: lines.length, q: fmtNum(qty) })} onSend={(c) => sendM.mutate(c)} />
    </>
  );
}
