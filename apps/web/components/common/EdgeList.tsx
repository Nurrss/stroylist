import { EDGE_KEYS, type Edges } from "@/lib/api/types";

const LABEL = { edge_l1: "L1", edge_l2: "L2", edge_w1: "W1", edge_w2: "W2" } as const;

/** Read-only кромка: the sides that need edge banding, or a dash. */
export function EdgeList({ e }: { e: Edges }) {
  const on = EDGE_KEYS.filter((k) => e[k]);
  if (!on.length) return <span className="text-muted">—</span>;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {on.map((k) => <span key={k} className="text-[12px] font-bold px-[6px] h-6 inline-flex items-center rounded-[6px] bg-primary-soft text-primary-onsoft">{LABEL[k]}</span>)}
    </span>
  );
}

export const EDGE_LABEL = LABEL;
