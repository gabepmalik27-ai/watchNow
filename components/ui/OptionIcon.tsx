/**
 * Line icons for choice tiles (Recommend's mood, time, experience and rating
 * steps). Same style as StatIcon: 24px grid, 2px round stroke, currentColor,
 * so the tile decides the color. Always decorative: the tile's text names it.
 */
export type OptionIconName =
  | "funny"
  | "exciting"
  | "relaxing"
  | "romantic"
  | "scary"
  | "emotional"
  | "magical"
  | "inspired"
  | "time-short"
  | "time-standard"
  | "time-long"
  | "easy"
  | "engaging"
  | "intense"
  | "rating-6"
  | "rating-7"
  | "rating-8";

const common = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

/** A clock face whose filled wedge shows how long the movie runs (fraction of the hour hand's sweep). */
function Clock({ fraction, size }: { fraction: number; size: number }) {
  const angle = fraction * 2 * Math.PI;
  const x = 12 + 6 * Math.sin(angle);
  const y = 12 - 6 * Math.cos(angle);
  const large = fraction > 0.5 ? 1 : 0;
  return (
    <svg width={size} height={size} {...common}>
      <circle cx="12" cy="12" r="9" />
      <path
        d={`M12 12V6A6 6 0 ${large} 1 ${x.toFixed(2)} ${y.toFixed(2)}Z`}
        fill="currentColor"
        fillOpacity={0.35}
        stroke="none"
      />
      <path d="M12 12V6" />
    </svg>
  );
}

/** Three rising bars; `level` of them are filled. */
function Bars({ level, size }: { level: 1 | 2 | 3; size: number }) {
  const bars = [
    { x: 3, y: 14, h: 6 },
    { x: 10, y: 9, h: 11 },
    { x: 17, y: 4, h: 16 },
  ];
  return (
    <svg width={size} height={size} {...common}>
      {bars.map((bar, i) => (
        <rect
          key={bar.x}
          x={bar.x}
          y={bar.y}
          width="4"
          height={bar.h}
          rx="1"
          fill={i < level ? "currentColor" : "none"}
          strokeOpacity={i < level ? 1 : 0.45}
        />
      ))}
    </svg>
  );
}

export function OptionIcon({ name, size = 24 }: { name: OptionIconName; size?: number }) {
  switch (name) {
    case "funny":
      return (
        <svg width={size} height={size} {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 14s1.5 2.5 4 2.5 4-2.5 4-2.5" />
          <path d="M9 9.5h.01M15 9.5h.01" strokeWidth={2.5} />
        </svg>
      );
    case "exciting":
      return (
        <svg width={size} height={size} {...common}>
          <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z" />
        </svg>
      );
    case "relaxing":
      return (
        <svg width={size} height={size} {...common}>
          <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z" />
        </svg>
      );
    case "romantic":
      return (
        <svg width={size} height={size} {...common}>
          <path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7.2 4.5 4.5 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z" />
        </svg>
      );
    case "scary":
      // A ghost.
      return (
        <svg width={size} height={size} {...common}>
          <path d="M5 21V11a7 7 0 0 1 14 0v10l-2.3-1.8L14.3 21 12 19.2 9.7 21l-2.4-1.8L5 21Z" />
          <path d="M9.5 11h.01M14.5 11h.01" strokeWidth={2.5} />
        </svg>
      );
    case "emotional":
      // A teardrop.
      return (
        <svg width={size} height={size} {...common}>
          <path d="M12 3s6 6.4 6 11a6 6 0 0 1-12 0c0-4.6 6-11 6-11Z" />
          <path d="M9.5 14.5a2.5 2.5 0 0 0 2 2.4" />
        </svg>
      );
    case "magical":
      // A wand with a spark.
      return (
        <svg width={size} height={size} {...common}>
          <path d="m4 20 10-10" />
          <path d="M17 3v4M15 5h4M20 10v2M19 11h2M11 3v2M10 4h2" />
        </svg>
      );
    case "inspired":
      // A mountain with a flag on top.
      return (
        <svg width={size} height={size} {...common}>
          <path d="m3 20 7-11 4 6 2-3 5 8H3Z" />
          <path d="M10 9V3l4 1.5-4 1.5" />
        </svg>
      );
    case "time-short":
      return <Clock fraction={0.25} size={size} />;
    case "time-standard":
      return <Clock fraction={0.5} size={size} />;
    case "time-long":
      return <Clock fraction={0.8} size={size} />;
    case "easy":
      return (
        <svg width={size} height={size} {...common}>
          <path d="M4 10h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-4Z" />
          <path d="M17 11h1.5a2.5 2.5 0 0 1 0 5H17" />
          <path d="M8 3v3M12 3v3" />
        </svg>
      );
    case "engaging":
      return (
        <svg width={size} height={size} {...common}>
          <path d="M9 18h6M10 21h4" />
          <path d="M12 3a6 6 0 0 0-3.5 10.9c.6.4 1 1.1 1 1.8V16h5v-.3c0-.7.4-1.4 1-1.8A6 6 0 0 0 12 3Z" />
        </svg>
      );
    case "intense":
      return (
        <svg width={size} height={size} {...common}>
          <path d="M12 22a7 7 0 0 0 7-7c0-4-3-6.5-4-10-2 1.5-3 3.5-3 5.5C10.5 9 9.5 8 9 6.5 6.5 9 5 11.5 5 15a7 7 0 0 0 7 7Z" />
        </svg>
      );
    case "rating-6":
      return <Bars level={1} size={size} />;
    case "rating-7":
      return <Bars level={2} size={size} />;
    case "rating-8":
      return <Bars level={3} size={size} />;
  }
}
