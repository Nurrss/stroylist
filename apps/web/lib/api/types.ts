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

export interface Product extends Edges {
  id: string;
  material: string;
  width_mm: string;
  length_mm: string;
  qty: number;
  note: string;
  is_hidden: boolean;
  updated_at: string;
}

export interface CatalogItem extends Edges {
  id: string;
  material: string;
  width_mm: string;
  length_mm: string;
  qty: number;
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
  materials: Facet[];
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
  stock: number;
  qty: number;
  available: boolean;
}

export interface Cart {
  groups: { seller_id: string; seller_name: string; lines: CartLine[]; total_qty: number }[];
  count: number;
  sellers: number;
  total_qty: number;
}

export interface Party {
  id: string;
  name: string;
  city: string;
  /** only present for the seller (buyer's contacts); buyers never get sellers' phones */
  phone?: string | null;
  whatsapp?: string | null;
}

export interface RequestBrief {
  id: string;
  number: number;
  status: ReqStatus;
  created_at: string;
  updated_at: string;
  counterpart: Party;
  items_count: number;
  total_qty: number;
  comment: string;
}

export interface RequestItem extends Edges {
  product_id: string | null;
  material: string;
  width_mm: string;
  length_mm: string;
  qty_requested: number;
  stock: number | null;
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

/** Мебельщик's own cutting list: Длина × Ширина × Кол-во + кромка */
export interface OrderLine extends Edges {
  length_mm: string;
  width_mm: string;
  qty: number;
}

export interface OrderDraft {
  lines: OrderLine[];
  comment: string;
  updated_at: string | null;
}

/** ЛДСП центр the order can be sent to */
export interface Center {
  id: string;
  name: string;
  city: string;
}
