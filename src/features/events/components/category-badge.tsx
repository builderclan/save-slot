import { EventCategory } from "@/types/database";

interface CategoryBadgeProps {
  category: EventCategory | string;
  className?: string;
  size?: "sm" | "md";
}

export interface CategoryStyle {
  bg: string;
  text: string;
  border: string;
  dot: string;
}

export const DEFAULT_CATEGORY_STYLE: CategoryStyle = {
  bg: "bg-zinc-50",
  text: "text-zinc-700",
  border: "border-zinc-200/80",
  dot: "bg-zinc-400",
};

export const CATEGORY_STYLES: Record<string, CategoryStyle> = {
  Tech: {
    bg: "bg-indigo-50/70",
    text: "text-indigo-700",
    border: "border-indigo-200/70",
    dot: "bg-indigo-500",
  },
  Arts: {
    bg: "bg-rose-50/80",
    text: "text-rose-700",
    border: "border-rose-200/80",
    dot: "bg-rose-500",
  },
  Career: {
    bg: "bg-amber-50/70",
    text: "text-amber-800",
    border: "border-amber-200/70",
    dot: "bg-amber-500",
  },
  Social: {
    bg: "bg-purple-50/70",
    text: "text-purple-700",
    border: "border-purple-200/70",
    dot: "bg-purple-500",
  },
  Sports: {
    bg: "bg-emerald-50/70",
    text: "text-emerald-700",
    border: "border-emerald-200/70",
    dot: "bg-emerald-500",
  },
  Academic: {
    bg: "bg-sky-50/70",
    text: "text-sky-700",
    border: "border-sky-200/70",
    dot: "bg-sky-500",
  },
  Workshop: {
    bg: "bg-orange-50/70",
    text: "text-orange-700",
    border: "border-orange-200/70",
    dot: "bg-orange-500",
  },
};

export function getCategoryStyle(category: EventCategory | string): CategoryStyle {
  return CATEGORY_STYLES[category] ?? DEFAULT_CATEGORY_STYLE;
}

export function CategoryBadge({
  category,
  className = "",
  size = "md",
  showDot = false,
}: CategoryBadgeProps & { showDot?: boolean }) {
  const style = getCategoryStyle(category);

  const sizeClasses = size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-2.5 py-1 text-xs";

  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium rounded-full border ${style.bg} ${style.text} ${style.border} ${sizeClasses} ${className}`}
    >
      {showDot && <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />}
      <span>{category}</span>
    </span>
  );
}
