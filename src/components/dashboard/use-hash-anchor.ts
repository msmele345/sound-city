"use client";

import { useEffect, useRef } from "react";

export function readHashTargetId(): string | null {
  if (typeof window === "undefined") return null;
  const raw = window.location.hash.slice(1);
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export function useHashAnchorScroll(prefix: string, ready: boolean | number) {
  const scrolledHash = useRef<string | null>(null);

  useEffect(() => {
    if (!ready) return;

    function scrollToHash() {
      const id = readHashTargetId();
      if (!id || !id.startsWith(prefix)) return;
      if (scrolledHash.current === id) return;
      const target = document.getElementById(id);
      if (!(target instanceof HTMLElement)) return;
      scrolledHash.current = id;
      if (typeof target.scrollIntoView === "function") {
        target.scrollIntoView();
      }
    }

    scrollToHash();
    window.addEventListener("hashchange", scrollToHash);
    return () => window.removeEventListener("hashchange", scrollToHash);
  }, [prefix, ready]);
}
