"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Download, FileSpreadsheet, Upload } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type DragEvent } from "react";
import { CabinetHeader } from "@/components/layout/CabinetHeader";
import { Guard } from "@/components/layout/Guard";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { Link } from "@/i18n/navigation";
import { api, download } from "@/lib/api/client";
import type { Product } from "@/lib/api/types";
import { EdgeList } from "@/components/common/EdgeList";
import { edgeVal } from "@/components/seller/validation";
import { fmtMm } from "@/lib/format";

interface PreviewRow { row: number; data: Record<string, string | number | boolean | null>; errors: Record<string, string> }
/** clean rows carry booleans; rows with errors carry the raw cell («Да», «+», 1…) */
const on = (v: unknown) => v === true || ((typeof v === "string" || typeof v === "number") && edgeVal(String(v)) === "1");
interface Preview { total: number; ok: number; bad: number; rows: PreviewRow[] }

export default function ImportPage() {
  return (
    <Guard roles={["seller"]}>
      {(me) => (
        <div className="min-h-screen flex flex-col">
          <CabinetHeader me={me} />
          <ImportFlow />
        </div>
      )}
    </Guard>
  );
}

function ImportFlow() {
  const t = useTranslations("Import");
  const cellT = useTranslations("cell");
  const locale = useLocale();
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mode, setMode] = useState<"append" | "replace">("append");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [result, setResult] = useState<{ created: number; skipped: number; before: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const { data: current } = useQuery({ queryKey: ["seller-products"], queryFn: () => api<Product[]>("/api/seller/products") });
  const cur = current?.length ?? 0;
  const steps = t.raw("steps") as string[];
  const cols = t.raw("cols") as string[];

  async function upload(f: File) {
    setFile(f);
    setError(null);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", f);
      setPreview(await api<Preview>("/api/seller/products/import/preview", { form: fd }));
      setStep(2);
    } catch (e) { setError(e); } finally { setBusy(false); if (input.current) input.current.value = ""; }
  }
  async function commit() {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      const rows = preview.rows.filter((r) => !Object.keys(r.errors).length).map((r) => r.data);
      const r = await api<{ created: number; skipped: number }>("/api/seller/products/import/commit", { json: { mode, rows } });
      setResult({ ...r, before: cur });
      await qc.invalidateQueries({ queryKey: ["seller-products"] });
      setStep(3);
    } catch (e) { setError(e); } finally { setBusy(false); }
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files[0];
    if (f) void upload(f);
  }
  const restart = () => { setStep(1); setPreview(null); setFile(null); setResult(null); setError(null); };
  const num = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "number" || /^\d+(\.\d+)?$/.test(String(v)) ? fmtMm(String(v), locale) : String(v));
  const total = result ? (mode === "append" ? result.before + result.created : result.created) : 0;

  return (
    <main className="max-w-[1100px] w-full mx-auto px-4 sm:px-6 pt-7 pb-12 box-border flex flex-col gap-[22px]">
      <nav aria-label={t("crumb")} className="text-[14px] text-muted flex gap-2"><Link href="/seller/products">{t("crumb")}</Link><span aria-hidden>/</span><span>{t("h1")}</span></nav>
      <div className="flex flex-wrap justify-between items-end gap-4">
        <h1 className="m-0 text-[30px] font-extrabold h-tight">{t("h1")}</h1>
        <ol className="list-none m-0 p-0 flex gap-2 flex-wrap">
          {steps.map((label, i) => {
            const n = i + 1, on = step === n, done = step > n;
            return (
              <li key={label} aria-current={on ? "step" : undefined} className={`flex items-center gap-2 text-[14px] font-semibold py-[6px] pl-[6px] pr-3 rounded-full ${on ? "bg-primary-soft text-primary-onsoft" : "bg-white text-muted border border-line"}`}>
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold ${on || done ? "bg-primary text-white" : "bg-line text-text2"}`}>{done ? "✓" : n}</span>{label}
              </li>
            );
          })}
        </ol>
      </div>
      <ErrorBox error={error} />

      {step === 1 && (
        <div className="grid gap-5 items-start grid-cols-[repeat(auto-fit,minmax(min(100%,320px),1fr))]">
          <div className="bg-white border border-line rounded-[18px] p-6 flex flex-col gap-[14px]">
            <span className="text-[18px] font-bold">{t("s1h")}</span>
            <p className="m-0 text-[15px] text-[#475263] leading-[1.5]">{t("s1p")}</p>
            <div className="overflow-x-auto border border-line rounded-[10px]">
              <table className="border-collapse text-[13px] w-full">
                <thead><tr className="bg-success-soft text-success-on text-left">
                  {cols.map((c) => <th key={c} scope="col" className="px-[10px] py-2 font-bold whitespace-nowrap border-r border-[#D5E9DF]">{c}</th>)}
                </tr></thead>
              </table>
            </div>
            <button type="button" onClick={() => void download("/api/seller/products/template.xlsx")} className="btn btn-secondary self-start h-11 px-4 text-[15px]"><Download size={18} className="text-success-icon" aria-hidden />{t("template")}</button>
          </div>
          <div className="bg-white border border-line rounded-[18px] p-6 flex flex-col gap-[14px]">
            <span className="text-[18px] font-bold">{t("s2h")}</span>
            <button type="button" disabled={busy} onClick={() => input.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
              className={`border-2 border-dashed rounded-[14px] px-5 py-9 flex flex-col items-center gap-[10px] text-ink ${drag ? "border-primary bg-primary-soft" : "border-[#B8C4E8] bg-[#F5F7FD]"}`}>
              <span className="w-[52px] h-[52px] rounded-[14px] bg-primary-soft text-primary flex items-center justify-center"><Upload size={26} aria-hidden /></span>
              <span className="text-[16px] font-bold">{busy ? t("checking") : t("drop")}</span>
              <span className="text-[14px] text-muted">{t("limits")}</span>
            </button>
            <input ref={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" tabIndex={-1} aria-hidden
              onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); }} />
          </div>
        </div>
      )}

      {step === 2 && preview && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <span className="flex items-center gap-[10px] bg-white border border-line rounded-[12px] px-4 py-3 text-[15px]"><FileSpreadsheet size={20} className="text-success-icon" aria-hidden /><strong>{file?.name}</strong><span className="text-muted">{t("rows", { n: preview.total })}</span></span>
            <span className="flex items-center gap-2 bg-success-soft text-success-on rounded-[12px] px-4 py-3 text-[15px] font-bold">{t("ready", { n: preview.ok })}</span>
            {preview.bad > 0 && <span className="flex items-center gap-2 bg-accent-soft text-accent-on rounded-[12px] px-4 py-3 text-[15px] font-bold"><AlertTriangle size={18} aria-hidden />{t("bad", { n: preview.bad })}</span>}
          </div>
          <div className="bg-white border border-line rounded-[16px] overflow-x-auto max-h-[560px]">
            <table className="w-full min-w-[640px] border-collapse text-[14px]">
              <thead className="sticky top-0"><tr className="bg-thead text-text2 text-left">
                <th scope="col" className="px-4 py-[10px] font-semibold">{t("c_row")}</th>
                <th scope="col" className="p-[10px] font-semibold">{t("c_mat")}</th>
                {(["c_w", "c_l", "c_q"] as const).map((k) => <th key={k} scope="col" className="p-[10px] font-semibold text-right">{t(k)}</th>)}
                <th scope="col" className="p-[10px] font-semibold">{t("c_edge")}</th>
                <th scope="col" className="px-4 py-[10px] font-semibold">{t("c_check")}</th>
              </tr></thead>
              <tbody>
                {preview.rows.slice(0, 200).map((r) => {
                  const bad = Object.keys(r.errors).length > 0;
                  const cls = (f: string) => `p-[10px] text-right tnum ${r.errors[f] ? "bg-accent-soft text-accent-on font-bold" : ""}`;
                  const first = Object.entries(r.errors)[0];
                  return (
                    <tr key={r.row} className={`border-t border-divider ${bad ? "bg-[#FFFBF3]" : ""}`}>
                      <td className="px-4 py-[10px] text-muted tnum">{r.row}</td>
                      <td className={`p-[10px] font-semibold ${r.errors.material ? "bg-accent-soft text-accent-on" : ""}`}>{String(r.data.material ?? "—") || "—"}</td>
                      {(["width_mm", "length_mm", "qty"] as const).map((f) => (
                        <td key={f} className={cls(f)}>{num(r.data[f])}</td>
                      ))}
                      <td className="p-[10px]"><EdgeList e={{ edge_l1: on(r.data.edge_l1), edge_l2: on(r.data.edge_l2), edge_w1: on(r.data.edge_w1), edge_w2: on(r.data.edge_w2) }} /></td>
                      <td className="px-4 py-[10px]">
                        <span className={`badge !text-[13px] !px-[10px] !py-1 ${bad ? "bg-accent-soft text-accent-on" : "bg-success-soft text-success-on"}`}>
                          {first ? `${t(`fields.${first[0]}` as "fields.material")} — ${cellT(first[1] as "required")}` : t("ok")}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {preview.rows.length > 200 && <span className="text-[13px] text-muted">{t("only_first")}</span>}
          <fieldset className="border-0 m-0 p-0 flex flex-wrap gap-3">
            <legend className="text-[15px] font-bold p-0 mb-[10px]">{t("mode_q")}</legend>
            {([["append", t("add_h"), t("add_p", { cur, sum: cur + preview.ok })], ["replace", t("rep_h"), t("rep_p", { cur })]] as const).map(([k, h, p]) => (
              <label key={k} className={`flex gap-[10px] items-start flex-[1_1_280px] px-4 py-[14px] rounded-[12px] cursor-pointer bg-white border-2 ${mode === k ? "border-primary" : "border-line"}`}>
                <input type="radio" name="mode" checked={mode === k} onChange={() => setMode(k)} className="w-[18px] h-[18px] mt-[2px] accent-primary" />
                <span className="flex flex-col gap-[2px]"><strong className="text-[15px]">{h}</strong><span className="text-[14px] text-muted">{p}</span></span>
              </label>
            ))}
          </fieldset>
          <div className="flex flex-wrap gap-3">
            <button type="button" disabled={busy || preview.ok === 0} onClick={() => void commit()} className="btn btn-primary text-[16px] font-bold h-[50px] px-6 rounded-[12px]">{t("do", { n: preview.ok })}</button>
            <button type="button" onClick={restart} className="btn btn-secondary text-[15px] h-[50px] px-5 rounded-[12px]">{t("other")}</button>
          </div>
        </div>
      )}

      {step === 3 && result && (
        <div className="max-w-[520px] w-full mx-auto mt-6 bg-white border border-line rounded-[22px] p-6 sm:p-10 flex flex-col gap-4 items-center text-center">
          <span className="w-16 h-16 rounded-full bg-success-soft text-success-icon flex items-center justify-center"><Check size={32} strokeWidth={2.5} aria-hidden /></span>
          <h2 className="m-0 text-[26px] font-extrabold">{t("done_h", { n: result.created })}</h2>
          <p className="m-0 text-[15px] text-[#475263] leading-[1.5]">
            {mode === "append" ? t("done_add", { sum: total }) : t("done_rep", { sum: total })}{" "}
            {result.skipped > 0 && t("done_skip", { n: result.skipped })}
          </p>
          <Link href="/seller/products" className="self-stretch text-center bg-primary hover:bg-primary-hover !text-white text-[16px] font-bold p-4 rounded-[12px]">{t("open")}</Link>
          <button type="button" onClick={restart} className="text-[14px] font-semibold text-muted bg-transparent border-0 p-2">{t("again")}</button>
        </div>
      )}
      {busy && step !== 1 && <Spinner />}
    </main>
  );
}
