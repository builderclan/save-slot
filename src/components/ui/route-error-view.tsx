"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, RefreshCw, Home } from "lucide-react";

export interface RouteErrorLink {
  href: string;
  label: string;
  icon?: ReactNode;
}

export interface RouteErrorViewProps {
  error: Error & { digest?: string };
  reset: () => void;
  eyebrow?: string;
  eyebrowClassName?: string;
  title: string;
  description: string;
  retryLabel?: string;
  retryClassName?: string;
  digestPrefix?: string;
  icon?: ReactNode;
  iconContainerClassName?: string;
  homeLink?: RouteErrorLink;
  secondaryLink?: RouteErrorLink;
  logLabel?: string;
}

export function RouteErrorView({
  error,
  reset,
  eyebrow,
  eyebrowClassName = "text-amber-600",
  title,
  description,
  retryLabel = "Retry",
  retryClassName,
  digestPrefix = "Ref:",
  icon,
  iconContainerClassName = "bg-amber-50 border-amber-200 text-amber-600",
  homeLink = { href: "/", label: "Campus calendar" },
  secondaryLink,
  logLabel = "Route error caught by boundary:",
}: RouteErrorViewProps) {
  useEffect(() => {
    console.error(logLabel, error);
  }, [error, logLabel]);

  return (
    <div className="flex-1 w-full flex flex-col items-center justify-center px-4 py-16 sm:px-6 lg:px-8 bg-zinc-50/50">
      <div className="max-w-md w-full text-center space-y-6">
        <div
          className={`inline-flex items-center justify-center w-12 h-12 rounded-xl border ${iconContainerClassName}`}
        >
          {icon ?? <AlertCircle className="w-6 h-6" aria-hidden="true" />}
        </div>

        <div className="space-y-2">
          {eyebrow && (
            <p
              className={`text-xs font-mono font-semibold tracking-wider uppercase ${eyebrowClassName}`}
            >
              {eyebrow}
            </p>
          )}
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-zinc-900">
            {title}
          </h1>
          <p className="text-sm text-zinc-600 leading-relaxed">{description}</p>
          {error?.digest && (
            <p className="text-[11px] font-mono text-zinc-400 pt-1">
              {digestPrefix} {error.digest}
            </p>
          )}
        </div>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className={
              retryClassName ??
              "w-full sm:w-auto btn-base btn-primary text-sm whitespace-nowrap"
            }
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>{retryLabel}</span>
          </button>

          {secondaryLink && (
            <Link
              href={secondaryLink.href}
              className="w-full sm:w-auto btn-base btn-secondary text-sm whitespace-nowrap"
            >
              {secondaryLink.icon}
              <span>{secondaryLink.label}</span>
            </Link>
          )}

          {homeLink && (
            <Link
              href={homeLink.href}
              className="w-full sm:w-auto btn-base btn-secondary text-sm whitespace-nowrap"
            >
              {homeLink.icon ?? <Home className="w-4 h-4" aria-hidden="true" />}
              <span>{homeLink.label}</span>
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
