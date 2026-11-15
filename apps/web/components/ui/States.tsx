"use client";

import { useTranslations } from "next-intl";
import { ApiError } from "@/lib/api/client";

export function Spinner({ label }: { label?: string }) {
  const t = useTranslations("common");
  return (
    <div role="status" className="flex items-center justify-center gap-3 p-10 text-muted text-[15px]">
      <span className="w-5 h-5 rounded-full border-2 border-field border-t-primary animate-spin" aria-hidden />
      {label ?? t("loading")}
    </div>
  );
}

/** Translates an API error code into a message. */
export function useErrorText() {
  const t = useTranslations("errors");
  return (e: unknown): string => {
    if (e instanceof ApiError) {
      const d = e.data as Record<string, unknown>;
      const vals = {
        m: Math.ceil(Number(d.retry_after ?? 900) / 60),
        s: Number(d.retry_after ?? 60),
        n: Number(d.attempts_left ?? d.limit ?? 0),
      };
      if (e.code === "validation" && d.fields && typeof d.fields === "object") {
        const first = Object.values(d.fields as Record<string, string>)[0];
        if (first && t.has(first)) return t(first, vals);
      }
      if (t.has(e.code)) return t(e.code, vals);
      return t("generic");
    }
    if (e instanceof TypeError) return t("network");
    return t("generic");
  };
}

export function ErrorBox({ error }: { error: unknown }) {
  const text = useErrorText();
  if (!error) return null;
  return <div role="alert" className="rounded-[12px] bg-accent-soft text-accent-deep border border-accent-border px-4 py-3 text-[14px]">{text(error)}</div>;
}
