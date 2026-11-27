"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CreditCard, Flag, History, LogOut, Search, Users } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Guard } from "@/components/layout/Guard";
import { Badge, PAY_TONE, USER_TONE } from "@/components/ui/Badge";
import { LangSwitch } from "@/components/ui/LangSwitch";
import { LogoMark, SITE_NAME } from "@/components/ui/Logo";
import { ConfirmModal } from "@/components/ui/Modal";
import { ErrorBox, Spinner } from "@/components/ui/States";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { api } from "@/lib/api/client";
import { fmtDate, fmtDateTime, fmtKzt, fmtNum, formatPhone, daysAgo } from "@/lib/format";
import { useConfig } from "@/lib/hooks";
import { useCityName } from "@/lib/useCities";

type Tab = "users" | "payments" | "complaints" | "audit";
interface AdminUser { id: string; role: string; name: string; phone: string; email: string | null; city: string; status: string; access_until: string | null; trial_ends_at: string | null; products: number }
interface UsersPage { items: AdminUser[]; total: number; counts: Record<string, number> }
interface AdminPayment { id: string; created_at: string; user_name: string; user_phone: string; plan: string; amount_kzt: number; status: string; provider: string; provider_payment_id: string }
interface PaymentsPage { items: AdminPayment[]; total: number; kpi: Record<string, number>; month: string }
interface AdminComplaint { id: string; reason: string; text: string; status: string; created_at: string; product_id: string; product: string; product_hidden: boolean; seller_name: string; reporter_name: string }
interface ComplaintsPage { items: AdminComplaint[]; counts: Record<string, number> }
interface Audit { id: number; actor_name: string | null; action: string; target: string; data: Record<string, unknown>; created_at: string }

function Kpis({ items }: { items: { label: string; value: string; sub: string }[] }) {
  return (
    <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(200px,1fr))]">
      {items.map((k) => (
        <div key={k.label} className="bg-white border border-line rounded-[16px] px-5 py-[18px] flex flex-col gap-[6px]">
          <span className="text-[14px] text-muted">{k.label}</span>
          <span className="text-[30px] font-extrabold h-tight tnum">{k.value}</span>
          <span className="text-[13px] text-muted">{k.sub}</span>
        </div>
      ))}
    </div>
  );
}

const pill = (on: boolean) => `border-0 font-semibold text-[14px] px-3 h-9 rounded-[8px] ${on ? "bg-white text-ink shadow-[0_1px_3px_rgba(14,21,37,0.1)]" : "bg-transparent text-muted"}`;

function UsersTab() {
  const t = useTranslations("Admin");
  const c = useTranslations("common");
  const locale = useLocale();
  const city = useCityName();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [dq, setDq] = useState("");
  const [role, setRole] = useState<"" | "seller" | "buyer">("");
  const [status, setStatus] = useState("");
  const [confirm, setConfirm] = useState<{ u: AdminUser; kind: "extend" | "block" } | null>(null);
  useEffect(() => { const id = setTimeout(() => setDq(q), 350); return () => clearTimeout(id); }, [q]);
  const p = new URLSearchParams();
  if (dq) p.set("q", dq);
  if (role) p.set("role", role);
  if (status) p.set("status", status);
  const { data, error, isLoading } = useQuery({ queryKey: ["admin-users", p.toString()], queryFn: () => api<UsersPage>(`/api/admin/users?${p}`), placeholderData: keepPreviousData });
  const act = useMutation({
    mutationFn: ({ u, kind }: { u: AdminUser; kind: "extend" | "block" }) =>
      kind === "extend" ? api(`/api/admin/users/${u.id}/extend`, { method: "POST" }) : api(`/api/admin/users/${u.id}/block`, { json: { blocked: u.status !== "blocked" } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-users"] }),
  });
  const roles = t.raw("roles") as string[];
  const cnt = data?.counts ?? {};
  return (
    <>
      <Kpis items={[
        { label: t("k_users"), value: fmtNum(cnt.all ?? 0), sub: t("k_users_sub") },
        { label: t("k_active"), value: fmtNum(cnt.active ?? 0), sub: t("k_active_sub") },
        { label: t("k_trial"), value: fmtNum(cnt.trial ?? 0), sub: t("k_trial_sub") },
        { label: t("k_off"), value: fmtNum((cnt.expired ?? 0) + (cnt.blocked ?? 0)), sub: t("k_off_sub") },
      ]} />
      <ErrorBox error={error || act.error} />
      <div className="bg-white border border-line rounded-[16px] overflow-hidden">
        <div className="flex flex-wrap gap-[10px] items-center px-4 py-[14px] border-b border-line">
          <label className="flex-[1_1_260px] flex items-center gap-2 h-[42px] px-3 border border-field rounded-[10px] text-muted">
            <Search size={18} aria-hidden /><span className="sr-only">{t("search")}</span>
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("search_ph")} className="text-[14px] border-0 outline-none flex-1 min-w-0 bg-transparent text-ink" />
          </label>
          <div role="group" aria-label={t("f_role")} className="flex bg-chip rounded-[10px] p-[3px]">
            {(["", "seller", "buyer"] as const).map((r, i) => <button key={r} type="button" aria-pressed={role === r} onClick={() => setRole(r)} className={pill(role === r)}>{roles[i]}</button>)}
          </div>
          <label className="flex items-center gap-2 text-[14px] text-muted"><span className="sr-only">{t("f_status")}</span>
            <select value={status} onChange={(e) => setStatus(e.target.value)} className="text-[14px] h-[42px] px-[10px] border border-field rounded-[10px] bg-white text-ink">
              <option value="">{t("any_status")}</option>
              {(["trial", "active", "expired", "blocked"] as const).map((s) => <option key={s} value={s}>{c(`user_status.${s}`)} · {cnt[s] ?? 0}</option>)}
            </select>
          </label>
        </div>
        <div className="overflow-x-auto">
          {isLoading ? <Spinner /> : (
            <table className="w-full min-w-[980px] border-collapse text-[14px]">
              <thead><tr className="bg-thead text-text2 text-left">
                <th scope="col" className="px-4 py-[10px] font-semibold">{t("c_user")}</th>
                <th scope="col" className="p-[10px] font-semibold">{t("c_role")}</th>
                <th scope="col" className="p-[10px] font-semibold">{t("c_city")}</th>
                <th scope="col" className="p-[10px] font-semibold">{t("c_status")}</th>
                <th scope="col" className="p-[10px] font-semibold">{t("c_until")}</th>
                <th scope="col" className="px-4 py-[10px] font-semibold text-right">{t("c_actions")}</th>
              </tr></thead>
              <tbody>
                {data?.items.map((u) => (
                  <tr key={u.id} className="border-t border-divider">
                    <td className="px-4 py-[10px]"><span className="flex flex-col gap-[2px]"><strong>{u.name}</strong><span className="text-[13px] text-muted">{formatPhone(u.phone)}{u.email ? ` · ${u.email}` : ""}{u.role === "seller" ? ` · ${t("products", { n: u.products })}` : ""}</span></span></td>
                    <td className="p-[10px]">{c(u.role as "seller")}</td>
                    <td className="p-[10px] text-text2">{city(u.city)}</td>
                    <td className="p-[10px]"><Badge tone={USER_TONE[u.status] ?? "gray"} size="md">{c(`user_status.${u.status}` as "user_status.trial")}</Badge></td>
                    <td className="p-[10px] tnum">{u.status === "blocked" ? "—" : fmtDate(u.access_until && (!u.trial_ends_at || u.access_until > u.trial_ends_at) ? u.access_until : u.trial_ends_at, locale)}</td>
                    <td className="py-2 px-4 text-right">
                      {u.role !== "admin" && (
                        <span className="inline-flex gap-2">
                          <button type="button" disabled={act.isPending} onClick={() => setConfirm({ u, kind: "extend" })} className="text-[13px] font-bold h-9 px-3 rounded-[8px] border border-primary bg-white text-primary whitespace-nowrap">{t("extend")}</button>
                          <button type="button" disabled={act.isPending} onClick={() => (u.status === "blocked" ? act.mutate({ u, kind: "block" }) : setConfirm({ u, kind: "block" }))} className="text-[13px] font-bold h-9 px-3 rounded-[8px] border border-field bg-white text-text2 whitespace-nowrap">{u.status === "blocked" ? t("unblock") : t("block")}</button>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {data?.items.length === 0 && <div className="p-10 text-center text-muted">{t("empty")}</div>}
        </div>
      </div>
      <ConfirmModal
        open={!!confirm}
        title={confirm?.kind === "block" ? t("confirm_block", { n: confirm.u.name }) : t("confirm_extend", { n: confirm?.u.name ?? "" })}
        confirm={confirm?.kind === "block" ? t("block") : t("extend")}
        cancel={c("cancel")}
        danger={confirm?.kind === "block"}
        onConfirm={() => confirm && act.mutate(confirm)}
        onClose={() => setConfirm(null)}
      />
    </>
  );
}

function PaymentsTab() {
  const t = useTranslations("Admin");
  const c = useTranslations("common");
  const locale = useLocale();
  const [month, setMonth] = useState("");
  const { data: cfg } = useConfig();
  const { data, error, isLoading } = useQuery({ queryKey: ["admin-payments", month], queryFn: () => api<PaymentsPage>(`/api/admin/payments${month ? `?month=${month}` : ""}`), placeholderData: keepPreviousData });
  const k = data?.kpi ?? {};
  const monthName = data ? new Intl.DateTimeFormat(locale === "kk" ? "kk-KZ" : locale === "en" ? "en-GB" : "ru-RU", { month: "long", year: "numeric" }).format(new Date(`${data.month}-15`)) : "";
  return (
    <>
      <div className="flex justify-end">
        <label className="flex items-center gap-2 text-[14px] text-muted">{t("month")}
          <input type="month" value={month || data?.month || ""} onChange={(e) => setMonth(e.target.value)} className="text-[14px] h-[42px] px-[10px] border border-field rounded-[10px] bg-white text-ink" />
        </label>
      </div>
      <Kpis items={[
        { label: t("k_rev", { m: monthName }), value: fmtKzt(k.revenue ?? 0), sub: t("k_rev_sub", { n: k.paid_count ?? 0 }) },
        { label: t("k_sellers"), value: fmtKzt(k.seller_revenue ?? 0), sub: `${k.seller_count ?? 0} × ${fmtKzt(cfg?.price_seller ?? 99990)}` },
        { label: t("k_buyers"), value: fmtKzt(k.buyer_revenue ?? 0), sub: `${k.buyer_count ?? 0} × ${fmtKzt(cfg?.price_buyer ?? 19990)}` },
        { label: t("k_refunds"), value: fmtNum(k.refund_count ?? 0), sub: fmtKzt(k.refunds ?? 0) },
      ]} />
      <ErrorBox error={error} />
      <div className="bg-white border border-line rounded-[16px] overflow-x-auto">
        {isLoading ? <Spinner /> : (
          <table className="w-full min-w-[820px] border-collapse text-[14px]">
            <thead><tr className="bg-thead text-text2 text-left">
              <th scope="col" className="px-4 py-[10px] font-semibold">{t("c_date")}</th>
              <th scope="col" className="p-[10px] font-semibold">{t("c_user")}</th>
              <th scope="col" className="p-[10px] font-semibold">{t("c_plan")}</th>
              <th scope="col" className="p-[10px] font-semibold text-right">{t("c_sum")}</th>
              <th scope="col" className="p-[10px] font-semibold">{t("c_status")}</th>
              <th scope="col" className="px-4 py-[10px] font-semibold">{t("c_pid")}</th>
            </tr></thead>
            <tbody>
              {data?.items.map((p) => (
                <tr key={p.id} className="border-t border-divider">
                  <td className="px-4 py-3 tnum">{fmtDateTime(p.created_at, locale)}</td>
                  <td className="p-3"><span className="flex flex-col gap-[2px]"><strong>{p.user_name}</strong><span className="text-[13px] text-muted tnum">{formatPhone(p.user_phone)}</span></span></td>
                  <td className="p-3">{c(p.plan as "seller")}</td>
                  <td className="p-3 text-right font-bold tnum whitespace-nowrap">{fmtKzt(p.amount_kzt)}</td>
                  <td className="p-3"><Badge tone={PAY_TONE[p.status] ?? "gray"} size="md">{c(`pay_status.${p.status}` as "pay_status.paid")}</Badge></td>
                  <td className="px-4 py-3 text-muted tnum text-[13px] break-all">{p.provider} · {p.provider_payment_id}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data?.items.length === 0 && <div className="p-10 text-center text-muted">{t("empty")}</div>}
      </div>
    </>
  );
}

function ComplaintsTab() {
  const t = useTranslations("Admin");
  const k = useTranslations("Catalog");
  const b = useTranslations("Buyer");
  const qc = useQueryClient();
  const [status, setStatus] = useState<"open" | "resolved" | "rejected">("open");
  const { data, error, isLoading } = useQuery({ queryKey: ["admin-complaints", status], queryFn: () => api<ComplaintsPage>(`/api/admin/complaints?status=${status}`) });
  const act = useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: "hide" | "reject" | "unhide" }) => api(kind === "unhide" ? `/api/admin/products/${id}/unhide` : `/api/admin/complaints/${id}/${kind}`, { method: "POST" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-complaints"] }),
  });
  const upd = b.raw("upd") as string[];
  const when = (iso: string) => { const d = daysAgo(iso); return (d < 3 ? upd[d] : undefined) ?? k("upd_days", { n: d }); };
  return (
    <>
      <div role="group" aria-label={t("c_status")} className="self-start flex bg-[#E9ECF0] rounded-[10px] p-[3px]">
        {(["open", "resolved", "rejected"] as const).map((s) => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={pill(status === s)}>
            {t(s === "open" ? "c_open" : s === "resolved" ? "c_resolved" : "c_rejected")} · {data?.counts[s] ?? 0}
          </button>
        ))}
      </div>
      <ErrorBox error={error || act.error} />
      {isLoading ? <Spinner /> : (
        <div className="flex flex-col gap-3">
          {data?.items.map((r) => (
            <div key={r.id} className="bg-white border border-line rounded-[16px] px-5 py-[18px] flex flex-wrap gap-[14px] items-center">
              <span className="w-10 h-10 rounded-[10px] bg-accent-soft text-accent-on flex items-center justify-center flex-none"><Flag size={20} aria-hidden /></span>
              <span className="flex-[1_1_320px] flex flex-col gap-1">
                <strong className="text-[15px]">{k(`reasons.${r.reason}` as "reasons.other")}</strong>
                <span className="text-[14px] text-muted">{t("complaint_detail", { p: r.product, s: r.seller_name, b: r.reporter_name, d: when(r.created_at) })}</span>
                {r.text && <span className="text-[14px] text-text2 whitespace-pre-wrap break-words">«{r.text}»</span>}
              </span>
              <span className="flex gap-2">
                {r.status === "open" ? (
                  <>
                    <button type="button" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, kind: "hide" })} className="text-[13px] font-bold h-[38px] px-[14px] rounded-[8px] border-0 bg-dark text-white">{t("hide")}</button>
                    <button type="button" disabled={act.isPending} onClick={() => act.mutate({ id: r.id, kind: "reject" })} className="text-[13px] font-bold h-[38px] px-[14px] rounded-[8px] border border-field bg-white text-ink">{t("reject")}</button>
                  </>
                ) : r.product_hidden ? (
                  <button type="button" disabled={act.isPending} onClick={() => act.mutate({ id: r.product_id, kind: "unhide" })} className="text-[13px] font-bold h-[38px] px-[14px] rounded-[8px] border border-field bg-white text-ink">{t("unhide")}</button>
                ) : null}
              </span>
            </div>
          ))}
          {data?.items.length === 0 && <div className="bg-white border border-line rounded-[16px] p-10 text-center text-muted">{t("empty")}</div>}
        </div>
      )}
    </>
  );
}

function AuditTab() {
  const t = useTranslations("Admin");
  const locale = useLocale();
  const { data, error, isLoading } = useQuery({ queryKey: ["admin-audit"], queryFn: () => api<Audit[]>("/api/admin/audit?limit=200") });
  return (
    <>
      <ErrorBox error={error} />
      <div className="bg-white border border-line rounded-[16px] overflow-x-auto">
        {isLoading ? <Spinner /> : (
          <table className="w-full min-w-[820px] border-collapse text-[14px]">
            <thead><tr className="bg-thead text-text2 text-left">
              <th scope="col" className="px-4 py-[10px] font-semibold">{t("c_date")}</th>
              <th scope="col" className="p-[10px] font-semibold">{t("actor")}</th>
              <th scope="col" className="p-[10px] font-semibold">{t("action")}</th>
              <th scope="col" className="px-4 py-[10px] font-semibold">{t("target")}</th>
            </tr></thead>
            <tbody>
              {data?.map((a) => (
                <tr key={a.id} className="border-t border-divider align-top">
                  <td className="px-4 py-[10px] tnum whitespace-nowrap">{fmtDateTime(a.created_at, locale)}</td>
                  <td className="p-[10px]">{a.actor_name ?? t("system")}</td>
                  <td className="p-[10px] font-semibold">{a.action}</td>
                  <td className="px-4 py-[10px] text-muted text-[13px] break-all">{a.target} {Object.keys(a.data).length ? JSON.stringify(a.data) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

function AdminApp() {
  const t = useTranslations("Admin");
  const c = useTranslations("common");
  const sp = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const qc = useQueryClient();
  const tab = ((sp.get("tab") as Tab) || "users") as Tab;
  const { data: openComplaints } = useQuery({ queryKey: ["admin-complaints", "open"], queryFn: () => api<ComplaintsPage>("/api/admin/complaints?status=open") });
  const menu: [Tab, string, typeof Users, number?][] = [
    ["users", t("users"), Users], ["payments", t("payments"), CreditCard], ["complaints", t("complaints"), Flag, openComplaints?.counts.open], ["audit", t("audit"), History],
  ];
  async function logout() {
    try { await api("/api/auth/logout", { method: "POST" }); } finally { qc.clear(); router.replace("/login"); }
  }
  return (
    <div className="min-h-screen flex flex-wrap">
      <nav aria-label={t("menu")} className="flex-[1_1_230px] max-w-full md:max-w-[260px] bg-dark text-white px-[14px] py-5 flex flex-col gap-1 box-border">
        <Link href="/" className="flex items-center gap-[10px] !text-white px-2 pb-5">
          <LogoMark size={32} />
          <span className="flex flex-col"><span className="text-[18px] font-extrabold">{SITE_NAME}</span><span className="text-[12px] text-dark-text">{t("brand")}</span></span>
        </Link>
        {menu.map(([k, label, Icon, badge]) => {
          const on = tab === k;
          return (
            <button key={k} type="button" aria-current={on ? "page" : undefined} onClick={() => router.replace(`${pathname}?tab=${k}`)}
              className={`flex items-center gap-3 px-3 h-11 border-0 rounded-[10px] text-[15px] ${on ? "bg-dark-2 text-white font-bold" : "bg-transparent text-dark-text font-medium hover:bg-dark-2"}`}>
              <Icon size={20} aria-hidden /><span className="flex-1 text-left">{label}</span>
              {!!badge && <span className="bg-accent text-ink text-[12px] font-extrabold px-2 py-[2px] rounded-full">{badge}</span>}
            </button>
          );
        })}
        <div className="mt-auto pt-6 flex flex-col gap-3">
          <LangSwitch compact />
          <button type="button" onClick={() => void logout()} className="flex items-center gap-3 px-3 h-11 border-0 rounded-[10px] bg-transparent text-dark-text text-[15px] hover:bg-dark-2"><LogOut size={20} aria-hidden />{c("logout")}</button>
        </div>
      </nav>
      <main className="flex-[999_1_720px] min-w-0 p-4 sm:p-7 flex flex-col gap-[22px] box-border">
        <h1 className="m-0 text-[28px] font-extrabold h-tight">{menu.find((m) => m[0] === tab)?.[1]}</h1>
        {tab === "users" && <UsersTab />}
        {tab === "payments" && <PaymentsTab />}
        {tab === "complaints" && <ComplaintsTab />}
        {tab === "audit" && <AuditTab />}
      </main>
    </div>
  );
}

export default function AdminPage() {
  return <Guard roles={["admin"]} needAccess={false}>{() => <AdminApp />}</Guard>;
}
