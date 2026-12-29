"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpen, FileText, Search } from "lucide-react";
import type { ClassroomSummary, FileSummary } from "@liveboard/shared";
import { listClassrooms, listFiles } from "@/lib/api";
import { classroomDetail, contentDetail } from "@/lib/routes";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { useContentOpenMode } from "./UserPreferencesProvider";

export function WorkspaceSearch({ toolbar = false }: { toolbar?: boolean }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [courses, setCourses] = useState<ClassroomSummary[] | null>(null);
  const [docs, setDocs] = useState<FileSummary[] | null>(null);
  const [failed, setFailed] = useState(false);
  const sameTab = useContentOpenMode();
  function start() {
    window.dispatchEvent(new Event("liveboard:open-search"));
    setQuery("");
    setCourses(null);
    setDocs(null);
    setFailed(false);
    setOpen(true);
  }
  useEffect(() => {
    // The persistent navigation owns the shortcut across all workspaces.
    if (toolbar) return;
    function key(e: KeyboardEvent) {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !document.querySelector('[role="dialog"],dialog[open]') &&
        !(
          e.target instanceof Element &&
          e.target.closest("input,textarea,[contenteditable]")
        )
      ) {
        e.preventDefault();
        start();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [toolbar]);
  useEffect(() => {
    if (!open) return;
    let active = true;
    const close = () => setOpen(false);
    window.addEventListener("popstate", close);
    listClassrooms()
      .then((r) => {
        if (active) setCourses(r.classrooms);
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          setCourses([]);
        }
      });
    listFiles()
      .then((r) => {
        if (active) setDocs(r.files);
      })
      .catch(() => {
        if (active) {
          setFailed(true);
          setDocs([]);
        }
      });
    return () => {
      window.removeEventListener("popstate", close);
      active = false;
    };
  }, [open]);
  const matches = (s: string) =>
    s.toLowerCase().includes(query.trim().toLowerCase());
  const lessons = courses?.filter((c) => matches(c.name)),
    files = docs?.filter((d) => matches(d.title));
  return (
    <>
      <Button
        className={
          toolbar ? "course-search-trigger" : "workspace-search-trigger"
        }
        variant="ghost"
        size={toolbar ? "sm" : "icon"}
        aria-keyshortcuts="Control+k Meta+k"
        aria-label="搜索课堂和文档"
        title="搜索课堂和文档 (Ctrl / ⌘ K)"
        onClick={start}
      >
        <Search />
        {toolbar && (
          <>
            搜索<kbd>⌘ / Ctrl K</kbd>
          </>
        )}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="workspace-search-dialog">
          <DialogTitle>搜索课堂和文档</DialogTitle>
          <Input
            placeholder="输入课堂或文档名称"
            aria-label="输入课堂或文档名称"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <div className="workspace-results">
            {lessons?.map((c) => (
              <Link
                prefetch={false}
                onClick={() => setOpen(false)}
                key={c.id}
                href={classroomDetail(c.id)}
              >
                <BookOpen />
                {c.name}
              </Link>
            ))}
            {files?.map((d) => (
              <Link
                prefetch={false}
                onClick={() => setOpen(false)}
                key={d.id}
                href={contentDetail(d.id)}
                target={sameTab ? undefined : "_blank"}
                rel="noopener noreferrer"
              >
                <FileText />
                {d.title}
              </Link>
            ))}
            {!courses || !docs ? (
              <span role="status">正在查找…</span>
            ) : failed ? (
              <span role="alert">部分内容加载失败，请重新搜索。</span>
            ) : !lessons?.length && !files?.length ? (
              <span>没有匹配的课堂或文档</span>
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
