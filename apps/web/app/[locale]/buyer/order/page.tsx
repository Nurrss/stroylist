"use client";

import { useQuery } from "@tanstack/react-query";
import { BuyerShell } from "@/components/buyer/BuyerShell";
import { OrderGrid } from "@/components/buyer/OrderGrid";
import { BuyerSubHeaderLink, RequestTabs } from "@/components/buyer/RequestTabs";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { api } from "@/lib/api/client";
import type { OrderDraft } from "@/lib/api/types";

/** Мебельщик: fill the cutting list → «Сохранить» → «Отправить» → city → ЛДСП центр */
function Order() {
  const { data, error, isLoading } = useQuery({ queryKey: ["order"], queryFn: () => api<OrderDraft>("/api/buyer/order"), refetchOnWindowFocus: false });
  return (
    <>
      <RequestTabs tab="order" />
      <ErrorBox error={error} />
      {isLoading || !data ? (!error && <Spinner />) : <OrderGrid initial={data} />}
    </>
  );
}

export default function BuyerOrderPage() {
  return (
    <BuyerShell middle={() => <BuyerSubHeaderLink />}>
      {() => <main className="max-w-[1160px] w-full mx-auto px-4 sm:px-6 pt-7 pb-12 box-border flex flex-col gap-5"><Order /></main>}
    </BuyerShell>
  );
}
