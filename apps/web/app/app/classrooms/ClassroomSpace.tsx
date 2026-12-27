"use client";
import { createContext, useContext } from "react";
import type { ClassroomSummary } from "@liveboard/shared";
import type { ClassroomDetailTab } from "@/lib/routes";
export interface Draft {
  title: string;
  content: string;
}
export const ClassroomSpace = createContext<{
  setTab: (tab: ClassroomDetailTab) => void;
  setSummary: (value: ClassroomSummary) => void;
  remove: (id: string) => void;
  drafts: Record<string, Draft>;
  saveDraft: (id: string, draft?: Draft) => void;
} | null>(null);
export function useClassroomSpace() {
  return useContext(ClassroomSpace);
}
