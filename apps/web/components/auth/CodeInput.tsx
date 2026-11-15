"use client";

import { useRef } from "react";

/** 6 boxes as in Recovery.dc.html; paste of the whole code works */
export function CodeInput({ value, onChange, label, digitLabel, invalid }: {
  value: string; onChange: (v: string) => void; label: string; digitLabel: string; invalid?: boolean;
}) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
  function set(i: number, d: string) {
    const arr = digits.slice();
    arr[i] = d;
    onChange(arr.join("").replace(/\s/g, ""));
  }
  return (
    <fieldset className="border-0 m-0 p-0">
      <legend className="sr-only">{label}</legend>
      <div className="grid grid-cols-6 gap-2">
        {digits.map((d, i) => (
          <input
            key={i}
            ref={(el) => { refs.current[i] = el; }}
            inputMode="numeric"
            autoComplete={i === 0 ? "one-time-code" : "off"}
            maxLength={1}
            value={d}
            aria-label={`${digitLabel} ${i + 1}`}
            aria-invalid={invalid || undefined}
            className={`text-[24px] font-bold text-center h-[58px] min-w-0 border rounded-[10px] ${invalid ? "border-[#C2410C]" : "border-field"}`}
            onChange={(e) => {
              const v = e.target.value.replace(/\D/g, "");
              if (v.length > 1) {
                onChange(v.slice(0, 6));
                refs.current[Math.min(v.length, 5)]?.focus();
                return;
              }
              set(i, v);
              if (v && i < 5) refs.current[i + 1]?.focus();
            }}
            onKeyDown={(e) => {
              if (e.key === "Backspace" && !d && i > 0) refs.current[i - 1]?.focus();
              if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
              if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
            }}
            onPaste={(e) => {
              const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
              if (v) {
                e.preventDefault();
                onChange(v);
                refs.current[Math.min(v.length, 5)]?.focus();
              }
            }}
          />
        ))}
      </div>
    </fieldset>
  );
}

