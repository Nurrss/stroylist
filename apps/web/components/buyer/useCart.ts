"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { Cart, Edges, Me } from "@/lib/api/types";

export function useCart() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["cart"], queryFn: () => api<Cart>("/api/buyer/cart") });
  const onCart = (c: Cart) => {
    qc.setQueryData(["cart"], c);
    qc.setQueryData<Me | null>(["me"], (m) => (m ? { ...m, cart_count: c.count } : m));
    void qc.invalidateQueries({ queryKey: ["catalog"] });
  };
  const put = useMutation({ mutationFn: ({ id, qty, edges }: { id: string; qty: number; edges?: Partial<Edges> }) => api<Cart>(`/api/buyer/cart/${id}`, { method: "PUT", json: { qty, ...edges } }), onSuccess: onCart });
  const remove = useMutation({ mutationFn: (id: string) => api<Cart>(`/api/buyer/cart/${id}`, { method: "DELETE" }), onSuccess: onCart });
  const clear = useMutation({ mutationFn: () => api<Cart>("/api/buyer/cart", { method: "DELETE" }), onSuccess: onCart });
  return { cart: q.data, isLoading: q.isLoading, error: q.error, put, remove, clear, refetch: q.refetch };
}
