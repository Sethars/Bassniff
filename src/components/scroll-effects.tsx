"use client";

import { useEffect } from "react";

export function ScrollEffects() {
  useEffect(() => {
    const body = document.body;
    const sync = () => body.toggleAttribute("data-page-scrolled", window.scrollY > 24);
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => {
      window.removeEventListener("scroll", sync);
      body.removeAttribute("data-page-scrolled");
    };
  }, []);
  return null;
}
