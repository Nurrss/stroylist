export type Role = "seller" | "buyer" | "admin";
export type ReqStatus = "new" | "in_progress" | "done" | "rejected";

export interface Me {
  id: string;
  role: Role;
  name: string;
  phone: string;
  email: string | null;
  city: string;
  locale: "kk" | "ru" | "en";
  trial_ends_at: string | null;
  access_until: string | null;
  access_ends_at: string | null;
  access_active: boolean;
  is_trial: boolean;
  days_left: number;
  price_kzt: number;
  new_requests: number;
  cart_count: number;
}

export interface AppConfig {
  site_name: string;
  price_seller: number;
  price_buyer: number;
  trial_days: number;
  period_days: number;
  phone_reveal_daily_limit: number;
  import_max_rows: number;
  import_max_mb: number;
  demo_sms_code: string | null;
  cities: string[];
  payment_provider: string;
}

export interface Product {
  id: string;
  material: string;
  width_mm: string;
  length_mm: string;
  thickness_mm: string;
  qty: number;
  price_kzt: number;
  city: string;
  note: string;
  is_hidden: boolean;
  updated_at: string;
}

export interface CatalogItem {
  id: string;
  material: string;
  width_mm: string;
  length_mm: string;
  thickness_mm: string;
  qty: number;
  price_kzt: number;
  city: string;
  note: string;
  updated_at: string;
  seller: { id: string; name: string };
  in_cart: boolean;
}

export interface Facet {
  value: string;
  count: number;
}

export interface CatalogPage {
  items: CatalogItem[];
  total: number;
  page: number;
  pages: number;
  page_size: number;
  cities: Facet[];
  materials: Facet[];
  thicknesses: string[];
}

/** Кромка: L1/L2 — long sides, W1/W2 — short sides */
export interface Edges {
  edge_l1: boolean;
  edge_l2: boolean;
  edge_w1: boolean;
  edge_w2: boolean;
}

export const EDGE_KEYS = ["edge_l1", "edge_l2", "edge_w1", "edge_w2"] as const;

export interface CartLine extends Edges {
  product_id: string;
  material: string;
  width_mm: string;
  length_mm: string;
  thickness_mm: string;
  price_kzt: number;
  city: string;
  stock: number;
  qty: number;
  sum_kzt: number;
  available: boolean;
}

export interface Cart {
  groups: { seller_id: string; seller_name: string; seller_city: string; lines: CartLine[]; total_kzt: number }[];
  count: number;
  sellers: number;
  total_kzt: number;
}

export interface Party {
  id: string;
  name: string;
  city: string;
  phone: string;
  whatsapp: string;
}

export interface RequestBrief {
  id: string;
  number: number;
  status: ReqStatus;
  created_at: string;
  updated_at: string;
  counterpart: Party;
  items_count: number;
  total_kzt: number;
  comment: string;
}

export interface RequestItem extends Edges {
  product_id: string | null;
  material: string;
  width_mm: string;
  length_mm: string;
  thickness_mm: string;
  price_kzt: number;
  city: string;
  qty_requested: number;
  stock: number | null;
  sum_kzt: number;
}

export interface RequestDetail extends RequestBrief {
  items: RequestItem[];
}

export interface RequestList {
  items: RequestBrief[];
  counts: Record<string, number>;
}

export interface Payment {
  id: string;
  plan: "seller" | "buyer";
  amount_kzt: number;
  status: "pending" | "paid" | "refunded" | "failed";
  provider: string;
  provider_payment_id: string;
  created_at: string;
  paid_at: string | null;
  access_until: string | null;
  receipt_to: string;
}
