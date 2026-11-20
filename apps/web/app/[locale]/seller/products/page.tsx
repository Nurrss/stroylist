"use client";

import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { ProductGrid } from "@/components/seller/ProductGrid";
import { SellerShell } from "@/components/seller/SellerShell";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { api } from "@/lib/api/client";
import type { Product } from "@/lib/api/types";

function Products() {
  const { data, error, isLoading } = useQuery({ queryKey: ["seller-products"], queryFn: () => api<Product[]>("/api/seller/products"), gcTime: 0 });
  if (isLoading) return <Spinner />;
  if (error || !data) return <ErrorBox error={error} />;
  return <ProductGrid initial={data} />;
}

export default function SellerProductsPage() {
  useTranslations();
  return <SellerShell>{() => <Products />}</SellerShell>;
}
