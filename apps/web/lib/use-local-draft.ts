"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";

// Users are site-wide. localStorage already scopes the key to the deployment origin.
export const DraftOwner = createContext<string | null>(null);

export function useLocalDraft<T>(
  resource: string | null,
  value: T | null,
  restore: (draft: T) => void,
) {
  const owner = useContext(DraftOwner);
  const key =
    owner && resource
      ? "liveboard:draft:v3:" + JSON.stringify([owner, resource])
      : null;
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const hydrate = useRef(restore);
  useEffect(() => {
    hydrate.current = restore;
  }, [restore]);
  const data = JSON.stringify(value);
  useEffect(() => {
    if (!key) return;
    try {
      const raw = localStorage.getItem(key);
      if (raw) hydrate.current(JSON.parse(raw) as T);
      setFailed(false);
    } catch {
      setFailed(true);
    }
    setLoaded(key);
  }, [key]);
  useEffect(() => {
    if (!key || loaded !== key) return;
    try {
      if (data === "null") localStorage.removeItem(key);
      else localStorage.setItem(key, data);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [data, key, loaded]);
  function clear() {
    if (key)
      try {
        localStorage.removeItem(key);
      } catch {
        setFailed(true);
      }
  }
  return { clear, available: Boolean(key && key === loaded && !failed) };
}
