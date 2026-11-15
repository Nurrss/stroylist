import type { ReactNode } from "react";

export type Tone = "blue" | "amber" | "green" | "gray";
const TONES: Record<Tone, string> = {
  blue: "bg-primary-soft text-primary-onsoft",
  amber: "bg-accent-soft text-accent-on",
  green: "bg-success-soft text-success-on",
  gray: "bg-chip text-text2",
};

export const REQ_TONE: Record<string, Tone> = { new: "blue", in_progress: "amber", done: "green", rejected: "gray" };
export const USER_TONE: Record<string, Tone> = { trial: "blue", expired: "amber", active: "green", blocked: "gray", unverified: "gray" };
export const PAY_TONE: Record<string, Tone> = { pending: "blue", paid: "green", refunded: "amber", failed: "gray" };

export function Badge({ tone, children, size = "sm" }: { tone: Tone; children: ReactNode; size?: "sm" | "md" }) {
  return <span className={`badge ${TONES[tone]} ${size === "md" ? "!text-[13px] !px-[10px] !py-[4px]" : ""}`}>{children}</span>;
}
