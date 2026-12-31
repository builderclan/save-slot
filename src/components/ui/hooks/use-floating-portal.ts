"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";

export interface FloatingPortalCoords {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

export interface UseFloatingPortalOptions {
  isOpen: boolean;
  onClose: () => void;
  triggerRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLElement | null>;
  flipThreshold?: number;
  maxHeightCap?: number;
  minHeightFloor?: number;
  getPopoverSize?: (
    rect: DOMRect,
    viewportWidth: number,
  ) => { width: number; left: number };
  onEscape?: () => void;
}

/**
 * Shared positioning, auto-flip, scroll/resize tracking (rAF-throttled),
 * outside-click dismissal, and optional Escape handling for portaled popovers.
 */
export function useFloatingPortal({
  isOpen,
  onClose,
  triggerRef,
  menuRef,
  flipThreshold = 220,
  maxHeightCap = 240,
  minHeightFloor = 120,
  getPopoverSize,
  onEscape,
}: UseFloatingPortalOptions): FloatingPortalCoords | null {
  const [coords, setCoords] = useState<FloatingPortalCoords | null>(null);

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();

    if (rect.bottom < 0 || rect.top > window.innerHeight) {
      onClose();
      return;
    }

    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    const openUpward = spaceBelow < flipThreshold && spaceAbove > spaceBelow;
    const availableSpace = openUpward ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(
      maxHeightCap,
      Math.max(minHeightFloor, availableSpace),
    );

    let width: number;
    let left: number;
    if (getPopoverSize) {
      const custom = getPopoverSize(rect, window.innerWidth);
      width = custom.width;
      left = custom.left;
    } else {
      width = Math.min(rect.width, window.innerWidth - 24);
      left = Math.max(12, Math.min(rect.left, window.innerWidth - width - 12));
    }

    setCoords({
      top: openUpward ? undefined : rect.bottom + 6,
      bottom: openUpward ? window.innerHeight - rect.top + 6 : undefined,
      left,
      width,
      maxHeight,
    });
  }, [
    triggerRef,
    onClose,
    flipThreshold,
    maxHeightCap,
    minHeightFloor,
    getPopoverSize,
  ]);

  useEffect(() => {
    if (!isOpen) {
      setCoords(null);
      return;
    }

    updatePosition();

    let rafId: number | null = null;
    const handleScrollOrResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        updatePosition();
      });
    };

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current &&
        !triggerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (onEscape && e.key === "Escape") {
        e.preventDefault();
        onEscape();
      }
    };

    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, {
      capture: true,
      passive: true,
    });
    document.addEventListener("mousedown", handleClickOutside);
    if (onEscape) {
      document.addEventListener("keydown", handleKeyDown);
    }

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
      document.removeEventListener("mousedown", handleClickOutside);
      if (onEscape) {
        document.removeEventListener("keydown", handleKeyDown);
      }
    };
  }, [isOpen, updatePosition, triggerRef, menuRef, onClose, onEscape]);

  return coords;
}
