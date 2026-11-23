"use client";

import { Flag } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import { useErrorText } from "@/components/ui/States";
import { api } from "@/lib/api/client";

export function ComplaintButton({ productId, title }: { productId: string; title: string }) {
  const k = useTranslations("Catalog");
  const c = useTranslations("common");
  const errText = useErrorText();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("wrong_price");
  const [text, setText] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState<unknown>(null);
  async function send() {
    setState("busy"); setError(null);
    try {
      await api(`/api/catalog/products/${productId}/complaints`, { json: { reason, text } });
      setState("done");
    } catch (e) { setError(e); setState("idle"); }
  }
  const reasons = ["wrong_price", "out_of_stock", "fraud", "other"] as const;
  return (
    <>
      <button type="button" aria-label={`${k("complain")}: ${title}`} title={k("complain")} onClick={() => { setOpen(true); setState("idle"); setText(""); }}
        className="w-8 h-8 rounded-[8px] border-0 bg-transparent text-faint hover:bg-chip hover:text-ink inline-flex items-center justify-center">
        <Flag size={16} aria-hidden />
      </button>
      <Modal open={open} onClose={() => setOpen(false)} title={k("complain_h")} closeLabel={c("close")}>
        {state === "done" ? (
          <>
            <p role="status" className="m-0 text-[15px] text-success-on font-semibold">{k("thanks")}</p>
            <button type="button" className="btn btn-primary h-11 px-4 self-end" onClick={() => setOpen(false)}>{c("close")}</button>
          </>
        ) : (
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); void send(); }}>
            <p className="m-0 text-[14px] text-muted">{title}</p>
            <fieldset className="border-0 m-0 p-0 flex flex-col gap-2">
              <legend className="text-[14px] font-semibold mb-2 p-0">{k("reason")}</legend>
              {reasons.map((r) => (
                <label key={r} className="flex items-center gap-[10px] min-h-[36px] text-[15px] cursor-pointer">
                  <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="w-[18px] h-[18px] accent-primary" />{k(`reasons.${r}`)}
                </label>
              ))}
            </fieldset>
            <label className="flex flex-col gap-[6px] text-[14px] font-semibold">{k("details")}
              <textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className="font-normal text-[15px] px-[14px] py-3 border border-field rounded-[10px] resize-y" />
            </label>
            {!!error && <p role="alert" className="m-0 text-[13px] text-[#B42318]">{errText(error)}</p>}
            <div className="flex justify-end gap-[10px]">
              <button type="button" className="btn btn-secondary h-11 px-4" onClick={() => setOpen(false)}>{c("cancel")}</button>
              <button type="submit" disabled={state === "busy"} className="btn btn-primary h-11 px-4">{k("send")}</button>
            </div>
          </form>
        )}
      </Modal>
    </>
  );
}
