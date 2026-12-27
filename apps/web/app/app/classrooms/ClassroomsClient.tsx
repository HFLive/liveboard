"use client";

import Link from "next/link";
import {
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  ChevronDown,
  ChevronRight,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  X,
} from "lucide-react";
import type {
  ClassroomMemberRole,
  ClassroomSummary,
  UserTagSummary,
  UserSummary,
} from "@liveboard/shared";
import {
  createClassroom,
  getMe,
  listClassrooms,
  listVisibilityUsers,
} from "@/lib/api";
import { ClassroomSpace, type Draft } from "./ClassroomSpace";
import { WorkspaceSearch } from "@/components/app-shell/WorkspaceSearch";
import { LessonArt } from "./LessonArt";
import type { useRouter } from "next/navigation";
import { classroomDetail, type ClassroomDetailTab } from "@/lib/routes";
import { IdentityName } from "@/components/IdentityName";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  FeedbackNotice,
  useFeedbackNotice,
} from "@/components/system/FeedbackNotice";
import {
  ClassroomDialog,
  ClassroomSearch,
  ClassroomSelect,
} from "./ClassroomControls";

type DraftRole = ClassroomMemberRole | "none";

/** 管理员可查看的课堂范围：实际参与（课堂成员）或全部可见课堂。 */
type ClassroomListView = "joined" | "all";

export function ClassroomsClient({
  children,
  currentId,
  router,
}: {
  children?: ReactNode;
  currentId?: string;
  router?: ReturnType<typeof useRouter>;
}) {
  const [tab, setTab] = useState<ClassroomDetailTab>("announcements");
  const [picker, setPicker] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [pinned, setPinned] = useState<string[]>([]);
  const [pinsOnly, onlyPins] = useState(false);
  const [folded, fold] = useState<string[]>([]);
  const [drafts, updateDrafts] = useState<Record<string, Draft>>({});
  const saveDraft = (id: string, draft?: Draft) =>
    updateDrafts((old) => {
      const next = { ...old };
      if (draft) next[id] = draft;
      else delete next[id];
      return next;
    });
  const setSummary = useCallback(
    ({
      id,
      name,
      description,
      role,
      deckCount,
      exerciseCount,
    }: ClassroomSummary) =>
      setClassrooms((old) =>
        old.map((item) =>
          item.id === id
            ? { ...item, name, description, role, deckCount, exerciseCount }
            : item,
        ),
      ),
    [],
  );
  const remove = (id: string) => {
    setClassrooms((list) => list.filter((r) => r.id !== id));
    if (pinned.includes(id)) pin(id);
    saveDraft(id);
  };

  const [classrooms, setClassrooms] = useState<ClassroomSummary[]>([]);
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [tags, setTags] = useState<UserTagSummary[]>([]);
  const [memberTagFilter, setMemberTagFilter] = useState("all");
  const [memberQuery, setMemberQuery] = useState("");
  const [roles, setRoles] = useState<Record<string, DraftRole>>({});
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [showCreate, setShowCreate] = useState(false);
  const [canCreate, setCanCreate] = useState(false);
  const [meId, setMeId] = useState<string | null>(null);
  const [view, setView] = useState<ClassroomListView>("joined");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorNotice, setError] = useFeedbackNotice();
  const [messageNotice, setMessage] = useFeedbackNotice();

  const filtered = useMemo(() => {
    // 管理员可查看的课堂包含未参与的（role 为 administrator），
    // 「我参与的」只保留具有教师/学生身份的课堂。
    const items =
      view === "joined"
        ? classrooms.filter((classroom) => classroom.role !== "administrator")
        : classrooms;
    const value = query.trim().toLowerCase();
    const visible = items
      .filter((r) => !pinsOnly || pinned.includes(r.id))
      .sort(
        (x, y) => Number(pinned.includes(y.id)) - Number(pinned.includes(x.id)),
      );
    return value
      ? visible.filter((classroom) =>
          `${classroom.name} ${classroom.description ?? ""}`
            .toLowerCase()
            .includes(value),
        )
      : visible;
  }, [classrooms, query, view, pinned, pinsOnly]);
  const active = classrooms.find((r) => r.id === currentId);
  const storageKey = (id: string) => "liveboard:classroom-pins:" + id;
  function pin(id: string) {
    const ids = pinned.includes(id)
      ? pinned.filter((x) => x !== id)
      : [...pinned, id];
    setPinned(ids);
    if (meId)
      try {
        localStorage.setItem(storageKey(meId), JSON.stringify(ids));
      } catch {
        setError("浏览器未允许保存置顶设置，本次仍然有效。");
      }
  }
  const first =
    classrooms.find(
      (r) => r.role !== "administrator" && pinned.includes(r.id),
    ) ?? classrooms.find((r) => r.role !== "administrator");
  useEffect(() => {
    if (!currentId && first && router)
      router.replace(classroomDetail(first.id));
  }, [currentId, first, router]);
  useEffect(() => {
    setPicker(false);
    if (active?.role === "administrator") setView("all");
  }, [currentId, active?.role]);
  useEffect(() => {
    const move = (e: KeyboardEvent) => {
      if (
        !router ||
        !e.altKey ||
        !["ArrowDown", "ArrowUp"].includes(e.key) ||
        document.querySelector('[role="dialog"]') ||
        (e.target instanceof Element &&
          e.target.closest("input,textarea,select,[contenteditable]"))
      )
        return;
      const order = (["teacher", "student", "administrator"] as const).flatMap(
        (role) => filtered.filter((r) => r.role === role),
      );
      const pos = order.findIndex((r) => r.id === currentId),
        next = order[pos + (e.key === "ArrowDown" ? 1 : -1)];
      if (pos >= 0 && next) {
        e.preventDefault();
        router.push(
          classroomDetail(
            next.id,
            next.role === "student" && tab === "members"
              ? "announcements"
              : tab,
          ),
        );
      }
    };
    window.addEventListener("keydown", move);
    return () => window.removeEventListener("keydown", move);
  }, [filtered, router, tab, currentId]);

  const filteredUsers = useMemo(() => {
    const value = memberQuery.trim().toLowerCase();
    return users.filter((user) => {
      if (
        memberTagFilter !== "all" &&
        !user.tags?.some((tag) => tag.id === memberTagFilter)
      ) {
        return false;
      }
      return value
        ? `${user.displayName} ${user.username}`.toLowerCase().includes(value)
        : true;
    });
  }, [users, memberTagFilter, memberQuery]);

  const selectedCounts = useMemo(() => {
    let teacher = 0;
    let student = 0;
    for (const role of Object.values(roles)) {
      if (role === "teacher") teacher += 1;
      if (role === "student") student += 1;
    }
    return { teacher, student, total: teacher + student };
  }, [roles]);

  useEffect(() => {
    let active = true;
    Promise.all([listClassrooms(), getMe()])
      .then(async ([classroomResult, meResult]) => {
        if (!active) return;
        setClassrooms(classroomResult.classrooms);
        const isAdmin = ["super_admin", "admin"].includes(
          meResult.user.systemRole,
        );
        setMeId(meResult.user.id);
        try {
          const saved: unknown = JSON.parse(
            localStorage.getItem(storageKey(meResult.user.id)) ?? "[]",
          );
          if (Array.isArray(saved))
            setPinned(saved.filter((id) => typeof id === "string"));
        } catch {
          /* Storage is optional. */
        }
        if (
          isAdmin &&
          classroomResult.classrooms.every((r) => r.role === "administrator")
        )
          setView("all");
        setCanCreate(isAdmin);
        // 课堂列表已可用时就结束主区域的加载状态。成员目录只供新建弹窗使用，
        // 不应让目录骨架与真实课堂同时存在。
        setLoading(false);
        if (isAdmin) {
          const userResult = await listVisibilityUsers();
          if (!active) return;
          setUsers(userResult.users);
          setTags(userResult.tags);
        }
      })
      .catch(
        (caught) =>
          active &&
          setError(caught instanceof Error ? caught.message : "加载课堂失败"),
      )
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [setError]);

  function openCreate() {
    // 默认把创建者设为教师：管理员创建课堂后只有教师能继续管理，
    // 不把自己设为教师就会在创建后失去编辑权限。
    setRoles((current) =>
      meId && !(meId in current) ? { ...current, [meId]: "teacher" } : current,
    );
    setPicker(false);
    setShowCreate(true);
  }

  async function onCreate(event: FormEvent) {
    event.preventDefault();
    const teacherUserIds = Object.entries(roles)
      .filter(([, role]) => role === "teacher")
      .map(([userId]) => userId);
    if (!name.trim()) {
      setError("请输入课堂名称");
      return;
    }
    if (!teacherUserIds.length) {
      setError("课堂至少需要一名教师");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const result = await createClassroom({
        name: name.trim(),
        description: description.trim() || undefined,
        teacherUserIds,
        studentUserIds: Object.entries(roles)
          .filter(([, role]) => role === "student")
          .map(([userId]) => userId),
      });
      setClassrooms((current) => [
        {
          ...result.classroom,
          members: undefined,
        },
        ...current,
      ]);
      setName("");
      setDescription("");
      setRoles({});
      setShowCreate(false);
      setMemberQuery("");
      setMemberTagFilter("all");
      setMessage("课堂已创建");
      setQuery("");
      onlyPins(false);
      fold([]);
      router?.push(classroomDetail(result.classroom.id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "创建课堂失败");
    } finally {
      setSaving(false);
    }
  }

  const directory = (
    <>
      <header className="course-directory-head">
        <strong>我的课堂</strong>
        {canCreate && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="新建课堂"
            title="新建课堂"
            onClick={openCreate}
          >
            <Plus />
          </Button>
        )}
      </header>
      <div className="course-find">
        <ClassroomSearch
          aria-label="搜索课堂"
          placeholder="查找课堂"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            fold([]);
          }}
        />
        <Button
          variant="outline"
          size="icon"
          aria-label="只看置顶课堂"
          title="只看置顶课堂"
          aria-pressed={pinsOnly}
          onClick={() => onlyPins(!pinsOnly)}
        >
          <Pin />
        </Button>
      </div>
      {canCreate && (
        <div
          role="group"
          aria-label="课堂范围"
          className="classrooms-view-switch"
        >
          {(["joined", "all"] as const).map((key) => (
            <Button
              variant="ghost"
              size="sm"
              key={key}
              aria-pressed={view === key}
              onClick={() => setView(key)}
            >
              {key === "joined" ? "我参与的" : "全部"}
            </Button>
          ))}
        </div>
      )}
      <section aria-label="课堂列表" className="course-list">
        {loading && (
          <>
            <span className="sr-only" role="status">
              正在加载课堂
            </span>
            {Array.from({ length: 4 }, (_, i) => (
              <div
                key={i}
                className="classroom-row-skeleton skeleton-block"
                aria-hidden="true"
              />
            ))}
          </>
        )}
        {(["teacher", "student", "administrator"] as const).map(
          (role, index) => {
            const rows = filtered.filter((r) => r.role === role);
            const expanded = !folded.includes(role);
            return rows.length ? (
              <section key={role}>
                <Button
                  variant="ghost"
                  size="sm"
                  className="course-group"
                  aria-expanded={expanded}
                  onClick={() =>
                    fold(
                      expanded
                        ? [...folded, role]
                        : folded.filter((k) => k !== role),
                    )
                  }
                >
                  <ChevronDown />
                  {["我教的", "我学的", "其他课堂"][index]}{" "}
                  <span>{rows.length}</span>
                </Button>
                {expanded &&
                  rows.map((r) => (
                    <Link
                      className="course-entry"
                      aria-current={r.id === currentId ? "page" : undefined}
                      key={r.id}
                      onClick={() => setPicker(false)}
                      href={classroomDetail(
                        r.id,
                        role === "student" && tab === "members"
                          ? "announcements"
                          : tab,
                      )}
                      title={r.name}
                    >
                      <LessonArt name={r.name} />
                      <span>
                        <strong>{r.name}</strong>
                        <small>
                          {r.description ||
                            `课件 ${r.deckCount} · 练习 ${r.exerciseCount}`}
                        </small>
                      </span>
                      {pinned.includes(r.id) && <Pin aria-label="置顶" />}
                    </Link>
                  ))}
              </section>
            ) : null;
          },
        )}
        {!loading && !filtered.length && (
          <div className="empty-panel">
            <strong>{classrooms.length ? "没有匹配的课堂" : "暂无课堂"}</strong>
            {classrooms.length > 0 && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setQuery("");
                  onlyPins(false);
                  setView("all");
                }}
              >
                显示全部
              </Button>
            )}
          </div>
        )}
      </section>
    </>
  );
  return (
    <div className="course-space" data-collapsed={collapsed}>
      <FeedbackNotice notice={errorNotice} tone="error" />
      <FeedbackNotice notice={messageNotice} tone="success" />
      <aside className="course-directory">{directory}</aside>
      <section className="course-canvas">
        <header className="course-bar">
          <Button
            className="course-collapse"
            size="icon"
            variant="ghost"
            title={collapsed ? "展开侧栏" : "收起侧栏"}
            aria-label={collapsed ? "展开侧栏" : "收起侧栏"}
            onClick={() => collapse(!collapsed)}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
          <Button
            className="course-switch"
            variant="ghost"
            aria-label="切换课堂"
            onClick={() => setPicker(true)}
          >
            切换课堂
            <ChevronDown />
          </Button>
          {active && (
            <>
              <ChevronRight />
              <strong>{active.name}</strong>
              <WorkspaceSearch toolbar />
              <Button
                variant="ghost"
                size="icon"
                className="course-pin"
                aria-pressed={pinned.includes(active.id)}
                aria-label={
                  pinned.includes(active.id) ? "取消置顶" : "置顶课堂"
                }
                title={pinned.includes(active.id) ? "取消置顶" : "置顶课堂"}
                onClick={() => pin(active.id)}
              >
                <Pin />
              </Button>
            </>
          )}
        </header>
        {currentId ? (
          <ClassroomSpace.Provider
            value={{
              setTab,
              setSummary,
              remove,
              drafts,
              saveDraft,
            }}
          >
            {children}
          </ClassroomSpace.Provider>
        ) : loading || first ? (
          <div
            className="skeleton-block course-placeholder"
            aria-label="正在打开课堂"
          />
        ) : (
          <div className="empty-panel">
            <strong>{classrooms.length ? "选择课堂" : "暂无课堂"}</strong>
            <span>
              {classrooms.length
                ? "切换课堂以查看课件和公告。"
                : canCreate
                  ? "新建课堂并指派教师和学生。"
                  : "管理员将你加入课堂后，会显示在这里。"}
            </span>
            {canCreate && (
              <Button onClick={openCreate}>
                <Plus />
                创建课堂
              </Button>
            )}
          </div>
        )}
      </section>
      <Dialog open={picker} onOpenChange={setPicker}>
        <DialogContent className="course-sheet">
          <DialogTitle>切换课堂</DialogTitle>
          {directory}
        </DialogContent>
      </Dialog>
      {showCreate ? (
        <ClassroomDialog
          className="classroom-create-modal"
          onClose={() => setShowCreate(false)}
          busy={saving}
        >
          <form className="classroom-dialog-form" onSubmit={onCreate}>
            <div className="classroom-dialog-head">
              <DialogTitle>新建课堂</DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                onClick={() => setShowCreate(false)}
                title="关闭"
                disabled={saving}
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="classroom-create-body">
              <label className="classroom-field">
                课堂名称
                <Input
                  maxLength={120}
                  onChange={(event) => setName(event.target.value)}
                  value={name}
                />
              </label>
              <label className="classroom-field">
                课堂说明
                <Textarea
                  maxLength={500}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={3}
                  value={description}
                />
              </label>
              <div className="classroom-member-assignment">
                <div className="classroom-member-assignment-head">
                  <div>
                    <strong>指派教师和学生</strong>
                    <span>至少选择一名教师，成员角色之后仍可调整。</span>
                  </div>
                  {selectedCounts.total ? (
                    <span className="classroom-member-assignment-count">
                      已选教师 {selectedCounts.teacher} · 学生{" "}
                      {selectedCounts.student}
                    </span>
                  ) : null}
                </div>
                {meId && roles[meId] !== "teacher" ? (
                  <p className="classroom-create-owner-warning">
                    你是创建者，如果没把自己设为教师，创建后就只能查看这个课堂，无法再编辑课堂内容。
                  </p>
                ) : null}
                <div className="classroom-member-filters">
                  <ClassroomSearch
                    aria-label="搜索成员"
                    onChange={(event) => setMemberQuery(event.target.value)}
                    placeholder="搜索成员"
                    value={memberQuery}
                  />
                  {tags.length ? (
                    <ClassroomSelect
                      label="按成员标签筛选"
                      onChange={setMemberTagFilter}
                      value={memberTagFilter}
                      options={[
                        { value: "all", label: "全部标签" },
                        ...tags.map((tag) => ({
                          value: tag.id,
                          label: tag.name,
                        })),
                      ]}
                    />
                  ) : null}
                </div>
                <div className="classroom-member-options">
                  {filteredUsers.length ? (
                    filteredUsers.map((user) => (
                      <div className="classroom-member-option" key={user.id}>
                        <span className="classroom-member-option-main">
                          <strong>
                            <IdentityName user={user} />
                          </strong>
                          {user.tags?.length ? (
                            <small>
                              {user.tags.map((tag) => tag.name).join("、")}
                            </small>
                          ) : null}
                        </span>
                        <ClassroomSelect<DraftRole>
                          label={`${user.displayName}的课堂角色`}
                          onChange={(role) =>
                            setRoles((current) => ({
                              ...current,
                              [user.id]: role,
                            }))
                          }
                          value={roles[user.id] ?? "none"}
                          options={[
                            { value: "none", label: "不加入" },
                            { value: "teacher", label: "教师" },
                            { value: "student", label: "学生" },
                          ]}
                        />
                      </div>
                    ))
                  ) : (
                    <p className="classroom-add-members-empty">
                      没有匹配的成员，调整标签或搜索词试试。
                    </p>
                  )}
                </div>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => setShowCreate(false)}
                type="button"
              >
                取消
              </Button>
              <Button disabled={saving} type="submit">
                {saving ? "创建中" : "创建课堂"}
              </Button>
            </DialogFooter>
          </form>
        </ClassroomDialog>
      ) : null}
    </div>
  );
}
