import Link from "next/link";
import type { ReactNode } from "react";
import { Panel } from "@/components/ui/Panel";

type StatCardProps = {
  value: string | number;
  label: string;
  /** A second muted line under the label. */
  sublabel?: string;
  /** Small decorative icon in the corner (see StatIcon). */
  icon?: ReactNode;
  /** 0–1: draws a thin meter under the value (e.g. average rating / 10). */
  meter?: number;
  /** A link shown instead of the sublabel, e.g. "Start a watchlist →" when the value is 0. */
  action?: { href: string; label: string };
};

export function StatCard({ value, label, sublabel, icon, meter, action }: StatCardProps) {
  return (
    <Panel className="relative flex flex-col overflow-hidden p-4 tablet:p-6">
      {icon ? (
        <span
          aria-hidden="true"
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl bg-electric/15 text-soft-blue tablet:right-6 tablet:top-6"
        >
          {icon}
        </span>
      ) : null}
      <p className="text-3xl font-bold tabular-nums text-text">{value}</p>
      <p className="mt-1 text-sm text-muted">{label}</p>
      {meter !== undefined ? (
        // Decorative: the value above already states the number.
        <span aria-hidden="true" className="mt-3 block h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-raised">
          <span
            className="block h-full rounded-full bg-gradient-to-r from-electric to-soft-blue"
            style={{ width: `${Math.max(0, Math.min(1, meter)) * 100}%` }}
          />
        </span>
      ) : null}
      {action ? (
        <Link
          href={action.href}
          className="mt-2 inline-flex min-h-11 w-fit items-center rounded text-sm font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
        >
          {action.label}
        </Link>
      ) : sublabel ? (
        <p className="mt-2 text-xs text-soft-blue">{sublabel}</p>
      ) : null}
    </Panel>
  );
}

/** 20px line icons for StatCard. Decorative only. */
export function StatIcon({ name }: { name: "watched" | "rated" | "average" | "watchlist" }) {
  const common = {
    width: 20,
    height: 20,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 2,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
  };
  switch (name) {
    case "watched":
      return (
        <svg {...common}>
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      );
    case "rated":
      return (
        <svg {...common}>
          <path d="M9 11l3 3 8-8" />
          <path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" />
        </svg>
      );
    case "average":
      return (
        <svg {...common}>
          <path d="M3 20h18" />
          <path d="M6 16v-4M10 16V8M14 16v-6M18 16V5" />
        </svg>
      );
    case "watchlist":
      return (
        <svg {...common}>
          <path d="M6 3h12v18l-6-4-6 4V3Z" />
        </svg>
      );
  }
}
