"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

export interface JogGingLogoProps {
  size?: "sm" | "md" | "lg";
  showWordmark?: boolean;
  subtitle?: string;
  className?: string;
}

const SIZE_PX: Record<NonNullable<JogGingLogoProps["size"]>, number> = {
  sm: 32,
  md: 44,
  lg: 68,
};

function FallbackPinSvg({ px }: { px: number }) {
  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Logo JogGing"
    >
      <defs>
        <linearGradient id="jg-pin-grad" x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#0EA5E9" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>
      </defs>
      <path
        d="M32 6C19.85 6 10 15.85 10 28C10 42.5 32 58 32 58C32 58 54 42.5 54 28C54 15.85 44.15 6 32 6Z"
        stroke="url(#jg-pin-grad)"
        strokeWidth="5"
        fill="#FFFFFF"
      />
      <path d="M41 18C45 14 50 14 52 13C51 19 48 23 42 23C41 21 41 19.5 41 18Z" fill="#10B981" />
      <text
        x="31"
        y="35"
        textAnchor="middle"
        fill="#059669"
        fontSize="20"
        fontWeight="800"
        fontFamily="Plus Jakarta Sans, sans-serif"
      >
        JG
      </text>
    </svg>
  );
}

export function JogGingLogo({
  size = "sm",
  showWordmark = false,
  subtitle,
  className,
}: JogGingLogoProps) {
  const px = SIZE_PX[size];
  const [srcIndex, setSrcIndex] = useState(0);
  const candidates = ["/images/logo-jogging.png", "/images/logo-jogging.jpg"];
  const failed = srcIndex >= candidates.length;

  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <div
        className="shrink-0 overflow-hidden rounded-xl bg-white flex items-center justify-center"
        style={{ width: px, height: px }}
      >
        {failed ? (
          <FallbackPinSvg px={px} />
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={candidates[srcIndex]}
            alt="Logo JogGing"
            width={px}
            height={px}
            fetchPriority={size === "lg" ? "high" : undefined}
            className="h-full w-full object-contain"
            onError={() => setSrcIndex((prev) => prev + 1)}
          />
        )}
      </div>
      {showWordmark && (
        <div className="flex flex-col leading-tight">
          <span
            className={cn(
              "font-extrabold tracking-tight text-slate-900",
              size === "lg" ? "text-2xl" : size === "md" ? "text-lg" : "text-base",
            )}
          >
            Jog<span className="text-emerald-600">Ging</span>
          </span>
          {subtitle && <span className="text-xs font-medium text-slate-500">{subtitle}</span>}
        </div>
      )}
    </div>
  );
}
