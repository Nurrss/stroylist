import type { ReactNode } from "react";
import { Footer, PublicHeader } from "./PublicHeader";

export function StaticPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-screen flex flex-col">
      <PublicHeader nav={false} />
      <main className="flex-1 max-w-[760px] w-full mx-auto px-4 sm:px-6 py-12 flex flex-col gap-4 text-[16px] leading-[1.6] text-text2">
        <h1 className="m-0 text-[32px] font-extrabold h-tight text-ink">{title}</h1>
        {children}
      </main>
      <Footer />
    </div>
  );
}
