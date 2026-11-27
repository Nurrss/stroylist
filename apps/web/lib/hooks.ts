"use client";

import { useQuery } from "@tanstack/react-query";
import { api, ApiError } from "./api/client";
import type { AppConfig, Me } from "./api/types";

export function useMe() {
  return useQuery<Me | null>({
    queryKey: ["me"],
    queryFn: async () => {
      try {
        return await api<Me>("/api/users/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    staleTime: 30_000,
  });
}

export function useConfig() {
  return useQuery<AppConfig>({
    queryKey: ["config"],
    queryFn: () => api<AppConfig>("/api/config"),
    staleTime: 10 * 60_000,
  });
}

export function homeFor(me: Pick<Me, "role" | "access_active"> | null | undefined): string {
  if (!me) return "/login";
  if (me.role === "admin") return "/admin";
  if (!me.access_active) return "/subscribe";
  return me.role === "seller" ? "/seller/products" : "/buyer/order";
}
