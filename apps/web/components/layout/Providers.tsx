"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { useErrorText } from "@/components/ui/States";
import { ApiError } from "@/lib/api/client";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            refetchOnWindowFocus: false,
            retry: (n, e) => !(e instanceof ApiError && e.status < 500) && n < 2,
          },
        },
      }),
  );
  return <QueryClientProvider client={client}>{children}<DownloadError /></QueryClientProvider>;
}

/** Toast for a failed file download (see download() in lib/api/client). */
function DownloadError() {
  const text = useErrorText();
  const [error, setError] = useState<unknown>(null);
  useEffect(() => {
    const h = (e: Event) => setError((e as CustomEvent).detail);
    window.addEventListener("download-error", h);
    return () => window.removeEventListener("download-error", h);
  }, []);
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(() => setError(null), 6000);
    return () => clearTimeout(id);
  }, [error]);
  if (!error) return null;
  return <div role="alert" className="fixed bottom-4 left-1/2 -translate-x-1/2 bg-dark text-white text-[14px] font-semibold px-4 py-3 rounded-[12px] shadow-lg z-50">{text(error)}</div>;
}
