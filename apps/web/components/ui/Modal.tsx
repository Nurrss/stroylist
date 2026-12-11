"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";

export function Modal({ open, onClose, title, children, closeLabel, width = 480 }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; closeLabel: string; width?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className="rounded-[18px] border border-line p-0 max-h-[calc(100vh-32px)] backdrop:bg-[rgba(14,21,37,0.45)]"
      style={{ width: `min(${width}px, calc(100vw - 32px))` }}
      aria-labelledby="modal-title"
    >
      <div className="p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <h2 id="modal-title" className="m-0 text-[20px] font-extrabold h-tight">{title}</h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="w-9 h-9 rounded-[8px] border-0 bg-transparent text-muted flex items-center justify-center hover:bg-chip">
            <X size={18} aria-hidden />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function ConfirmModal({ open, title, text, confirm, cancel, onConfirm, onClose, danger = false }: {
  open: boolean; title: string; text?: string; confirm: string; cancel: string; onConfirm: () => void; onClose: () => void; danger?: boolean;
}) {
  return (
    <Modal open={open} onClose={onClose} title={title} closeLabel={cancel}>
      {text && <p className="m-0 text-[15px] text-muted leading-[1.5]">{text}</p>}
      <div className="flex flex-wrap justify-end gap-[10px]">
        <button type="button" className="btn btn-secondary h-[44px] px-4 text-[15px]" onClick={onClose}>{cancel}</button>
        <button type="button" className={`btn h-[44px] px-4 text-[15px] border-0 text-white ${danger ? "bg-[#B42318] hover:bg-[#912018]" : "bg-primary hover:bg-primary-hover"}`} onClick={() => { onConfirm(); onClose(); }} autoFocus>{confirm}</button>
      </div>
    </Modal>
  );
}
