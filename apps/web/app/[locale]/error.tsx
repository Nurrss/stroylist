"use client";

import { useTranslations } from "next-intl";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  const c = useTranslations("common");
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="m-0 text-[28px] font-extrabold h-tight">{c("error_h")}</h1>
      <button type="button" onClick={reset} className="btn btn-primary h-11 px-5">{c("retry")}</button>
    </main>
  );
}
