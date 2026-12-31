import React from "react";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  hoverable?: boolean;
}

export function Card({
  hoverable = false,
  className = "",
  children,
  onClick,
  onKeyDown,
  role,
  tabIndex,
  ...props
}: CardProps) {
  const isClickable = Boolean(onClick);

  const handleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    const interactive = target.closest("button, a, input, select, textarea, [role='button']");
    if (interactive && interactive !== e.currentTarget && e.currentTarget.contains(interactive)) {
      return;
    }
    onClick?.(e);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) {
      onKeyDown?.(e);
      return;
    }
    if (isClickable && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      e.currentTarget.click();
    }
    onKeyDown?.(e);
  };

  return (
    <div
      role={role || (isClickable ? "button" : undefined)}
      tabIndex={tabIndex ?? (isClickable ? 0 : undefined)}
      onClick={isClickable ? handleClick : onClick}
      onKeyDown={handleKeyDown}
      className={`bg-white border border-zinc-200/80 rounded-2xl shadow-2xs ${
        hoverable || isClickable
          ? "hover:border-zinc-300 hover:shadow-xs transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zinc-900/10"
          : ""
      } ${className}`}
      {...props}
    >
      {children}
    </div>
  );
}
