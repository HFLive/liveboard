"use client";
import { useEffect } from "react";

// Next links do not trigger beforeunload. Intercept same-tab navigation
// before the router and title synchronizer receive the click.
export function useUnsavedChanges(dirty: boolean, message: string) {
  useEffect(() => {
    if (!dirty) return;
    function leaving(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    function follow(e: MouseEvent) {
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      )
        return;
      const link =
        e.target instanceof Element
          ? e.target.closest<HTMLAnchorElement>("a[href]")
          : null;
      if (
        !link ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      )
        return;
      const dest = new URL(link.href, location.href);
      if (
        dest.origin !== location.origin ||
        (dest.pathname === location.pathname && dest.search === location.search)
      )
        return;
      if (!window.confirm(message)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }
    window.addEventListener("beforeunload", leaving);
    window.addEventListener("click", follow, true);
    return () => {
      window.removeEventListener("beforeunload", leaving);
      window.removeEventListener("click", follow, true);
    };
  }, [dirty, message]);
}
