import { Link } from "@/i18n/navigation";

export const SITE_NAME = process.env.NEXT_PUBLIC_SITE_NAME || "Stroylist";

export function LogoMark({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
      <rect width="34" height="34" rx="8" fill="#2443B8" />
      <path d="M8 11h18M8 17h18M8 23h18M15 8v18" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ size = 34, text = 20, dark = false, className = "" }: { size?: number; text?: number; dark?: boolean; className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-[10px] ${dark ? "!text-white" : "!text-ink"} ${className}`}>
      <LogoMark size={size} />
      <span className="font-extrabold h-tight" style={{ fontSize: text }}>{SITE_NAME}</span>
    </Link>
  );
}
