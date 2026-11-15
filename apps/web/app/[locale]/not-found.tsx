"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const c = useTranslations("common");
  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="m-0 text-[32px] font-extrabold h-tight">{c("not_found_h")}</h1>
      <Link href="/" className="btn btn-primary h-11 px-5 !text-white">{c("to_home")}</Link>
    </main>
  );
}
