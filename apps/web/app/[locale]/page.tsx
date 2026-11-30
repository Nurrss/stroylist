"use client";

import { Check, Clock, FileDown, Globe, Hammer, Ruler, Scissors, Table } from "lucide-react";
import { useTranslations } from "next-intl";
import { Footer, PublicHeader } from "@/components/layout/PublicHeader";
import { Link } from "@/i18n/navigation";
import { fmtNum } from "@/lib/format";
import { useConfig, useMe, homeFor } from "@/lib/hooks";
import { useCityName } from "@/lib/useCities";

// Hero preview: a furniture maker's cutting list (length × width × qty + edge banding sides)
const PREVIEW = [
  [2750, 600, 2, "L1 L2"],
  [720, 560, 4, "L1"],
  [1566, 344, 32, "L1 W1 W2"],
  [1234, 343, 12, "—"],
  [800, 450, 6, "L1 L2 W1 W2"],
  [1242, 222, 13, "L1"],
] as const;
const CITIES = ["Алматы", "Астана", "Шымкент", "Караганда", "Актобе", "Атырау", "Павлодар", "Усть-Каменогорск", "Тараз", "Костанай"];

export default function MainPage() {
  const t = useTranslations("Main");
  const city = useCityName();
  const { data: cfg } = useConfig();
  const { data: me } = useMe();
  const ps = cfg?.price_seller ?? 99990;
  const pb = cfg?.price_buyer ?? 19990;
  const start = (role: "seller" | "buyer") => (me ? homeFor(me) : `/register?role=${role}`);

  const roles = [
    { title: t("sell_title"), price: ps, steps: [["s1h", "s1p"], ["s2h", "s2p"], ["s3h", "s3p"]] },
    { title: t("buy_title"), price: pb, steps: [["b1h", "b1p"], ["b2h", "b2p"], ["b3h", "b3p"]] },
  ];
  const features = [
    { h: t("f1h"), p: t("f1p"), Icon: Table },
    { h: t("f2h"), p: t("f2p"), Icon: FileDown },
    { h: t("f3h"), p: t("f3p"), Icon: Globe },
    { h: t("f4h"), p: t("f4p"), Icon: Ruler },
  ];
  const plans = [
    { key: "seller" as const, name: t("p_sell"), price: ps, items: [t("ps1"), t("ps2"), t("ps3"), t("ps4")], featured: true },
    { key: "buyer" as const, name: t("p_buy"), price: pb, items: [t("pb1"), t("pb2"), t("pb3"), t("pb4")], featured: false },
  ];

  return (
    <div className="min-h-screen">
      <PublicHeader />

      <section className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-12 sm:pt-[72px] pb-14 grid gap-12 items-center grid-cols-[repeat(auto-fit,minmax(min(100%,460px),1fr))]">
        <div className="flex flex-col gap-6">
          <span className="self-start flex items-center gap-2 bg-accent-soft text-accent-on text-[14px] font-semibold px-[14px] py-2 rounded-full">
            <Clock size={16} aria-hidden />{t("badge")}
          </span>
          <h1 className="m-0 text-[36px] sm:text-[52px] leading-[1.08] font-extrabold tracking-[-0.03em]">{t("h1")}</h1>
          <p className="m-0 text-[17px] sm:text-[19px] leading-[1.55] text-[#475263] max-w-[560px]">{t("lead")}</p>
          <div className="flex flex-wrap gap-3">
            <Link href={start("seller")} className="flex items-center gap-[10px] bg-primary hover:bg-primary-hover !text-white text-[16px] font-semibold px-6 py-4 rounded-[12px]">
              <Scissors size={18} aria-hidden />{t("cta_sell")}
            </Link>
            <Link href={start("buyer")} className="flex items-center gap-[10px] bg-white !text-ink text-[16px] font-semibold px-6 py-4 rounded-[12px] border border-field">
              <Hammer size={18} aria-hidden />{t("cta_buy")}
            </Link>
          </div>
          <p className="m-0 text-[14px] text-muted">{t("trial_note")}</p>
        </div>

        <div className="bg-white border border-line rounded-[18px] shadow-[0_24px_60px_-24px_rgba(14,21,37,0.25)] overflow-hidden">
          <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-line">
            <div className="flex flex-col gap-[2px]">
              <span className="text-[15px] font-bold">{t("prev_title")}</span>
              <span className="text-[13px] text-muted">{t("prev_sub")}</span>
            </div>
            <span className="bg-success-soft text-success-on text-[13px] font-semibold px-[10px] py-[6px] rounded-[8px]">{t("prev_badge")}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-[14px]">
              <thead>
                <tr className="bg-thead text-muted text-left">
                  <th className="px-4 py-[10px] font-semibold w-10">№</th>
                  <th className="px-3 py-[10px] font-semibold text-right">{t("c_len")}</th>
                  <th className="px-3 py-[10px] font-semibold text-right">{t("c_wid")}</th>
                  <th className="px-3 py-[10px] font-semibold text-right">{t("c_qty")}</th>
                  <th className="px-4 py-[10px] font-semibold">{t("c_edge")}</th>
                </tr>
              </thead>
              <tbody>
                {PREVIEW.map(([l, w, q, e], i) => (
                  <tr key={i} className="border-t border-divider">
                    <td className="px-4 py-[11px] text-muted tnum">{i + 1}</td>
                    <td className="px-3 py-[11px] text-right tnum">{l}</td>
                    <td className="px-3 py-[11px] text-right tnum">{w}</td>
                    <td className="px-3 py-[11px] text-right tnum">{q}</td>
                    <td className="px-4 py-[11px] text-text2 whitespace-nowrap">{e}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section id="how" className="max-w-[1240px] mx-auto px-4 sm:px-6 pt-10 pb-16 flex flex-col gap-8 scroll-mt-4">
        <div className="flex flex-col gap-[10px] max-w-[680px]">
          <h2 className="m-0 text-[30px] sm:text-[36px] font-extrabold h-tight">{t("how_title")}</h2>
          <p className="m-0 text-[17px] text-[#475263] leading-[1.55]">{t("how_lead")}</p>
        </div>
        <div className="grid gap-6 grid-cols-[repeat(auto-fit,minmax(min(100%,420px),1fr))]">
          {roles.map((r) => (
            <div key={r.title} className="bg-white border border-line rounded-[18px] p-6 sm:p-8 flex flex-col gap-[22px]">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h3 className="m-0 text-[22px] font-bold">{r.title}</h3>
                <span className="bg-primary-soft text-primary-onsoft text-[14px] font-bold px-3 py-[6px] rounded-[8px]">{fmtNum(r.price)} ₸</span>
              </div>
              {r.steps.map(([h, p], i) => (
                <div key={h} className="flex gap-4 items-start">
                  <span className="flex-none w-9 h-9 rounded-[10px] bg-dark text-white font-bold flex items-center justify-center">{i + 1}</span>
                  <div className="flex flex-col gap-1">
                    <span className="text-[16px] font-semibold">{t(h!)}</span>
                    <span className="text-[15px] text-muted leading-[1.5]">{t(p!)}</span>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </section>

      <section className="bg-dark text-white">
        <div className="max-w-[1240px] mx-auto px-4 sm:px-6 py-16 grid gap-8 grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))]">
          {features.map(({ h, p, Icon }) => (
            <div key={h} className="flex flex-col gap-3">
              <span className="w-11 h-11 rounded-[12px] bg-dark-2 flex items-center justify-center text-accent"><Icon size={22} aria-hidden /></span>
              <span className="text-[18px] font-bold">{h}</span>
              <span className="text-[15px] leading-[1.55] text-dark-text">{p}</span>
            </div>
          ))}
        </div>
      </section>

      <section id="pricing" className="max-w-[1240px] mx-auto px-4 sm:px-6 py-[72px] flex flex-col gap-8">
        <div className="flex flex-col gap-[10px] items-center text-center">
          <h2 className="m-0 text-[30px] sm:text-[36px] font-extrabold h-tight">{t("price_title")}</h2>
          <p className="m-0 text-[17px] text-[#475263]">{t("price_lead")}</p>
        </div>
        <div className="grid gap-6 max-w-[920px] w-full mx-auto grid-cols-[repeat(auto-fit,minmax(min(100%,380px),1fr))]">
          {plans.map((p) => (
            <div key={p.key} className={`bg-white rounded-[20px] p-6 sm:p-8 flex flex-col gap-4 ${p.featured ? "border-2 border-primary" : "border border-line"}`}>
              <div className="flex justify-between items-center gap-3">
                <span className="text-[20px] font-bold">{p.name}</span>
                <span className="bg-accent-soft text-accent-on text-[13px] font-bold px-[10px] py-[6px] rounded-[8px]">{t("trial3")}</span>
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-[44px] font-extrabold h-tight tnum">{fmtNum(p.price)}</span>
                <span className="text-[16px] text-muted">{t("per_month")}</span>
              </div>
              {p.items.map((it) => (
                <span key={it} className="flex gap-[10px] items-start text-[15px] leading-[1.45]"><Check size={18} strokeWidth={2.5} className="text-success-icon flex-none mt-[1px]" aria-hidden />{it}</span>
              ))}
              <Link href={start(p.key)} className="mt-2 text-center bg-primary hover:bg-primary-hover !text-white text-[16px] font-semibold px-5 py-[15px] rounded-[12px]">{t("start_free")}</Link>
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-[1240px] mx-auto px-4 sm:px-6 pb-[72px] flex flex-col gap-[18px] items-center">
        <span className="text-[15px] text-muted font-semibold">{t("cities_title")}</span>
        <div className="flex flex-wrap gap-[10px] justify-center">
          {CITIES.map((c) => (
            <Link key={c} href={me?.role === "buyer" ? `/catalog?city=${encodeURIComponent(c)}` : "/register?role=buyer"} className="bg-white border border-line !text-ink text-[15px] font-medium px-4 py-[10px] rounded-full">{city(c)}</Link>
          ))}
        </div>
      </section>
      <Footer />
    </div>
  );
}
