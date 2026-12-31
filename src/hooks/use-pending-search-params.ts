"use client";

import { useCallback, useEffect, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";

/**
 * Buffers back-to-back URL search param mutations so rapid filter/tab/drawer
 * updates never overwrite each other before Next.js commits searchParams.
 */
export function usePendingSearchParams(pathname: string) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchParamsStr = searchParams.toString();
  const pendingParamsRef = useRef<URLSearchParams | null>(null);

  useEffect(() => {
    pendingParamsRef.current = null;
  }, [searchParamsStr]);

  const updateUrlParams = useCallback(
    (
      updates: Record<string, string | null | undefined>,
      mode: "push" | "replace" = "replace",
    ) => {
      const base = pendingParamsRef.current
        ? pendingParamsRef.current.toString()
        : searchParamsStr;
      const next = new URLSearchParams(base);

      for (const [key, value] of Object.entries(updates)) {
        if (!value) {
          next.delete(key);
        } else {
          next.set(key, value);
        }
      }

      pendingParamsRef.current = next;
      const qs = next.toString();
      const target = qs ? `${pathname}?${qs}` : pathname;
      if (mode === "push") {
        router.push(target, { scroll: false });
      } else {
        router.replace(target, { scroll: false });
      }
    },
    [pathname, router, searchParamsStr],
  );

  return { searchParams, searchParamsStr, updateUrlParams };
}
