"use client";

import { useEffect } from "react";

/**
 * Prevents accidental mouse-wheel / trackpad scroll changes on any focused
 * <input type="number"> across the entire app while preserving smooth page scrolling.
 */
export function NumberInputScrollGuard() {
  useEffect(() => {
    const handleWheel = () => {
      const active = document.activeElement;
      if (active instanceof HTMLInputElement && active.type === "number") {
        active.blur();
      }
    };

    window.addEventListener("wheel", handleWheel, { passive: true, capture: true });
    return () => {
      window.removeEventListener("wheel", handleWheel, { capture: true });
    };
  }, []);

  return null;
}
