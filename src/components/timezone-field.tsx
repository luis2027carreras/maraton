"use client";

import { useEffect, useRef } from "react";

/** Hidden timezone input. On first-time onboarding it adopts the browser's timezone. */
export function TimezoneField({ saved, detect }: { saved: string; detect: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!detect || !ref.current) return;
    try {
      ref.current.value = Intl.DateTimeFormat().resolvedOptions().timeZone || saved;
    } catch { /* keep saved */ }
  }, [detect, saved]);
  return <input ref={ref} type="hidden" name="timezone" defaultValue={saved} />;
}
