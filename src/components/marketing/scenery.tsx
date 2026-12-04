import { cn } from "@/lib/utils";

/** A soft paper cloud. Purely decorative. */
export function Cloud({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 240 110" className={cn("pointer-events-none absolute", className)} style={style} aria-hidden>
      <g fill="#fff">
        <ellipse cx="70" cy="72" rx="58" ry="30" />
        <ellipse cx="120" cy="50" rx="52" ry="38" />
        <ellipse cx="172" cy="70" rx="56" ry="30" />
        <rect x="40" y="66" width="160" height="36" rx="18" />
      </g>
    </svg>
  );
}

/**
 * Cut-paper hills along the bottom edge of a sky panel: a periwinkle rise on
 * the left, a torn white sheet in the middle, a sheet of ruled butter paper on
 * the right.
 */
export function PaperHills({ className }: { className?: string }) {
  return (
    <div className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-[46%] overflow-hidden", className)} aria-hidden>
      <svg viewBox="0 0 1440 420" preserveAspectRatio="none" className="absolute inset-0 size-full">
        <path
          fill="#fff"
          d="M0 190 60 176l40 20 52-36 44 22 58-40 46 26 62-44 50 28 66-40 48 22 70-46 54 30 64-38 46 20 72-52 60 34 50-30 40 60 70-10 30 44 60-24 50 50 90-30 40 48 100-40 68 30V420H0Z"
        />
        <path fill="#aebff5" d="M0 250c90-46 210-70 330-50 120 22 190 92 300 110 70 12 110 30 130 110H0Z" />
        <path fill="#fde99b" d="M1030 300 1290 150l150 60v210H960Z" />
        <g stroke="#030302" strokeOpacity="0.18" strokeWidth="1.5">
          <path d="M1060 320 1440 150" />
          <path d="M1060 352 1440 182" />
          <path d="M1060 384 1440 214" />
          <path d="M1090 406 1440 248" />
        </g>
      </svg>
    </div>
  );
}
