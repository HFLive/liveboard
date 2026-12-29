"use client";

import { DraftOwner } from "@/lib/use-local-draft";
import Link from "next/link";
import { LessonArt } from "../LessonArt";
import { useClassroomSpace } from "../ClassroomSpace";
import { IdentityName } from "@/components/IdentityName";
import { useRouter } from "next/navigation";
import {
  ChangeEvent,
  useContext,
  FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ChevronDown,
  Folder,
  Megaphone,
  NotebookPen,
  Play,
  Presentation,
  Search,
  Users,
  Download,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  ClassroomAnnouncementSummary,
  ClassroomMemberRole,
  TeachingDeckSummary,
  UserTagSummary,
  UserSummary,
} from "@liveboard/shared";
import {
  apiResourceUrl,
  ClassroomDetail,
  ClassroomFileSummary,
  createClassroomAnnouncement,
  deleteClassroom,
  deleteClassroomAnnouncement,
  deleteClassroomFile,
  deleteExerciseSet,
  deleteTeachingDeck,
  ExerciseSetSummary,
  getClassroom,
  listClassroomFiles,
  listExerciseSets,
  listTeachingDecks,
  listVisibilityUsers,
  removeClassroomMember,
  uploadClassroomFileDirect,
  updateClassroomAnnouncement,
  updateClassroom,
  upsertClassroomMember,
} from "@/lib/api";
import {
  APP_ROUTES,
  classroomDetail,
  classroomExerciseNew,
  classroomTeachingNew,
  exerciseDetail,
  exerciseEdit,
  exerciseSubmissions,
  teachingEdit,
  teachingPresent,
} from "@/lib/routes";
import {
  formatDateTime,
  formatRelativeTime,
  submissionStatusLabel,
} from "@/lib/labels";
import { UserProfileLink } from "@/components/UserProfileLink";
import { SkeletonRows } from "@/components/system/ProgressiveLoading";
import { UploadTaskToast } from "@/components/upload/UploadTaskToast";
import {
  prepareUploadJobs,
  useUploadTask,
} from "@/components/upload/useUploadTask";
import {
  FeedbackNotice,
  useFeedbackNotice,
} from "@/components/system/FeedbackNotice";
import {
  AssetPreviewDialog,
  type AssetPreviewTarget,
} from "@/components/asset-preview/AssetPreviewDialog";

import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  ClassroomDialog,
  ClassroomRoleBadge,
  ClassroomSearch,
  ClassroomSelect,
} from "../ClassroomControls";

export type ClassroomTab =
  "announcements" | "teaching" | "exercises" | "files" | "members";

export function ClassroomDetailClient({
  classroomId,
  initialTab,
}: {
  classroomId: string;
  initialTab?: ClassroomTab;
}) {
  const [classroom, setClassroom] = useState<ClassroomDetail | null>(null);
  const [decks, setDecks] = useState<TeachingDeckSummary[]>([]);
  const [exercises, setExercises] = useState<ExerciseSetSummary[]>([]);
  const [files, setFiles] = useState<ClassroomFileSummary[]>([]);
  const [previewFile, setPreviewFile] = useState<AssetPreviewTarget | null>(
    null,
  );
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [tags, setTags] = useState<UserTagSummary[]>([]);
  const [memberTagFilter, setMemberTagFilter] = useState("all");
  const [memberQuery, setMemberQuery] = useState("");
  const [tab, setTab] = useState<ClassroomTab>(initialTab ?? "announcements");
  const [query, setQuery] = useState("");
  const [editingAnnouncement, setEditingAnnouncement] =
    useState<ClassroomAnnouncementSummary | null>(null);
  const [showAnnouncementEditor, setShowAnnouncementEditor] = useState(false);
  const [announcementTitle, setAnnouncementTitle] = useState("");
  const [announcementContent, setAnnouncementContent] = useState("");
  const [deletion, setDeletion] = useState<{
    kind: "文件" | "课件" | "练习" | "公告";
    name: string;
    run: () => Promise<void>;
  } | null>(null);
  const [removing, setRemoving] = useState(false);
  const [showClassroomEditor, setShowClassroomEditor] = useState(false);
  const [classroomName, setClassroomName] = useState("");
  const [classroomDescription, setClassroomDescription] = useState("");
  const [showClassroomDelete, setShowClassroomDelete] = useState(false);
  const [classroomDeleteStep, setClassroomDeleteStep] = useState<1 | 2>(1);
  const [classroomDeleteConfirmation, setClassroomDeleteConfirmation] =
    useState("");
  const [loading, setLoading] = useState(true);
  const [savingAnnouncement, setSavingAnnouncement] = useState(false);
  const [savingClassroom, setSavingClassroom] = useState(false);
  const [deletingClassroom, setDeletingClassroom] = useState(false);
  const retryFiles = useRef(new Map<string, File>());
  const owner = useContext(DraftOwner);
  const deckKey = owner
    ? "liveboard:deck-choice:" + JSON.stringify([owner, classroomId])
    : null;
  const [preferred, setPreferred] = useState<string | null>(null);
  useEffect(() => {
    if (deckKey)
      try {
        setPreferred(localStorage.getItem(deckKey));
      } catch {
        /* keep default */
      }
  }, [deckKey]);
  function rememberDeck(id: string) {
    setPreferred(id);
    if (deckKey)
      try {
        localStorage.setItem(deckKey, id);
      } catch {
        /* current page only */
      }
  }
  const [uploading, setUploading] = useState(false);
  const {
    tasks: uploadTasks,
    uploadFiles,
    cancelUpload,
    dismissUpload,
  } = useUploadTask();
  const [errorNotice, setError] = useFeedbackNotice();
  const [messageNotice, setMessage] = useFeedbackNotice();
  const error = errorNotice?.text ?? null;
  const space = useClassroomSpace();
  const setSummary = space?.setSummary,
    syncTab = space?.setTab;
  const draft = space?.drafts[classroomId];
  const [preview, setPreview] = useState(false);
  const [searching, setSearching] = useState(false);
  const [opened, expand] = useState<string | null>(null);
  const [pending, setPending] = useState([
    "teaching",
    "exercises",
    "files",
    "directory",
  ]);
  const [failed, markFailed] = useState<string[]>([]);
  useEffect(() => {
    syncTab?.(tab);
    setSearching(false);
    setQuery("");
  }, [tab, syncTab]);
  useEffect(() => {
    if (classroom) setSummary?.(classroom);
  }, [classroom, setSummary]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const router = useRouter();

  const addableUsers = useMemo(() => {
    const memberIds = new Set(
      classroom?.members?.map((member) => member.user.id) ?? [],
    );
    return users.filter((user) => !memberIds.has(user.id));
  }, [classroom?.members, users]);
  const matchingUsers = useMemo(() => {
    const normalizedMemberQuery = memberQuery.trim().toLowerCase();
    return addableUsers.filter(
      (user) =>
        (memberTagFilter === "all" ||
          user.tags?.some((tag) => tag.id === memberTagFilter)) &&
        (!normalizedMemberQuery ||
          `${user.displayName} ${user.username}`
            .toLowerCase()
            .includes(normalizedMemberQuery)),
    );
  }, [addableUsers, memberQuery, memberTagFilter]);
  const normalizedQuery = query.trim().toLowerCase();

  useEffect(() => {
    let active = true;
    function report(e: unknown) {
      if (active) setError(e instanceof Error ? e.message : "加载课堂失败");
    }
    function receive<T>(
      key: string,
      request: Promise<T>,
      save: (value: T) => void,
    ) {
      void request
        .then((data) => {
          if (active) save(data);
        })
        .catch((e) => {
          if (active) {
            markFailed((old) => [...old, key]);
            report(e);
          }
        })
        .finally(() => {
          if (active) setPending((old) => old.filter((k) => k !== key));
        });
    }
    void getClassroom(classroomId)
      .then(({ classroom }) => {
        if (!active) return;
        setClassroom(classroom);
        if (classroom.canManageMembers)
          receive("directory", listVisibilityUsers(), (data) => {
            setUsers(data.users);
            setTags(data.tags);
          });
      })
      .catch(report)
      .finally(() => {
        if (active) setLoading(false);
      });
    receive("teaching", listTeachingDecks(classroomId), (data) =>
      setDecks(data.decks),
    );
    receive("exercises", listExerciseSets(classroomId), (data) =>
      setExercises(data.exerciseSets),
    );
    receive("files", listClassroomFiles(classroomId), (data) =>
      setFiles(data.files),
    );
    return () => {
      active = false;
    };
  }, [classroomId, setError]);
  // 浏览器前进/后退或从子页面带 ?tab= 返回时，同步 URL 中的标签。
  useEffect(() => {
    const next = initialTab ?? "announcements";
    setTab((current) => (current === next ? current : next));
  }, [initialTab]);

  // 无权管理成员的用户不应停在成员标签（手动输入 ?tab=members 的情况）。
  useEffect(() => {
    if (classroom && tab === "members" && !classroom.canManageMembers) {
      selectTab("announcements");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroom, tab]);

  function selectTab(next: ClassroomTab) {
    setTab(next);
    router.replace(classroomDetail(classroomId, next), { scroll: false });
  }

  async function changeMember(
    userId: string,
    role: ClassroomMemberRole | "remove",
  ) {
    setError(null);
    try {
      const result =
        role === "remove"
          ? await removeClassroomMember(classroomId, userId)
          : await upsertClassroomMember(classroomId, userId, role);
      setClassroom(result.classroom);
      setMessage(role === "remove" ? "成员已移出课堂" : "成员角色已更新");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "更新成员失败");
    }
  }

  async function onUpload(event: ChangeEvent<HTMLInputElement>) {
    const selectedFiles = Array.from(event.target.files ?? []);
    event.target.value = "";
    await uploadBatch(selectedFiles);
  }

  async function uploadBatch(selectedFiles: File[]) {
    if (!selectedFiles.length || uploading) return;
    const jobs = prepareUploadJobs(
      selectedFiles,
      files.map((file) => file.filename),
      "当前课堂中已存在同名文件",
    );
    setUploading(true);
    setError(null);
    try {
      const outcomes = await uploadFiles(jobs, (job, options) =>
        uploadClassroomFileDirect(classroomId, job.file, options),
      );
      const failures = outcomes.filter((o) => o.error && !o.cancelled);
      for (const item of failures)
        retryFiles.current.set(item.taskId, item.job.file);
      const uploadedFiles = outcomes.flatMap((outcome) =>
        outcome.result ? [outcome.result.file] : [],
      );
      if (uploadedFiles.length > 0) {
        setFiles((current) => [...uploadedFiles, ...current]);
        const uploadedBytes = uploadedFiles.reduce(
          (total, file) => total + file.sizeBytes,
          0,
        );
        setClassroom((current) =>
          current
            ? {
                ...current,
                storageUsedBytes: current.storageUsedBytes + uploadedBytes,
                fileCount: current.fileCount + uploadedFiles.length,
              }
            : current,
        );
        if (!failures.length)
          setMessage(
            uploadedFiles.length === 1
              ? "课堂文件已上传"
              : uploadedFiles.length + " 个课堂文件已上传",
          );
      }
      if (failures.length)
        setError(
          "上传成功 " +
            uploadedFiles.length +
            " 个，失败 " +
            failures.length +
            " 个",
        );
    } finally {
      setUploading(false);
    }
  }

  async function onDeleteFile(file: ClassroomFileSummary) {
    try {
      await deleteClassroomFile(classroomId, file.id);
      setFiles((current) => current.filter((item) => item.id !== file.id));
      setClassroom((current) =>
        current
          ? {
              ...current,
              storageUsedBytes: Math.max(
                0,
                current.storageUsedBytes - file.sizeBytes,
              ),
              fileCount: Math.max(0, current.fileCount - 1),
            }
          : current,
      );
      setMessage("课堂文件已删除");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除失败");
    }
  }

  async function onDeleteDeck(deck: TeachingDeckSummary) {
    try {
      await deleteTeachingDeck(deck.id);
      setDecks((current) => current.filter((item) => item.id !== deck.id));
      setClassroom((current) =>
        current
          ? { ...current, deckCount: Math.max(0, current.deckCount - 1) }
          : current,
      );
      setMessage("课件已删除");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除课件失败");
    }
  }

  async function onDeleteExercise(exercise: ExerciseSetSummary) {
    try {
      await deleteExerciseSet(exercise.id);
      setExercises((current) =>
        current.filter((item) => item.id !== exercise.id),
      );
      setClassroom((current) =>
        current
          ? {
              ...current,
              exerciseCount: Math.max(0, current.exerciseCount - 1),
            }
          : current,
      );
      setMessage("练习已删除");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除练习失败");
    }
  }

  function openClassroomEditor() {
    if (!classroom) return;
    setClassroomName(classroom.name);
    setClassroomDescription(classroom.description ?? "");
    setShowClassroomEditor(true);
  }

  async function saveClassroom(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!classroomName.trim()) {
      setError("请输入课堂名称");
      return;
    }
    setSavingClassroom(true);
    setError(null);
    try {
      const result = await updateClassroom(classroomId, {
        name: classroomName.trim(),
        description: classroomDescription.trim(),
      });
      setClassroom(result.classroom);
      setShowClassroomEditor(false);
      setMessage("课堂信息已更新");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "更新课堂失败");
    } finally {
      setSavingClassroom(false);
    }
  }

  function openClassroomDelete() {
    setShowClassroomEditor(false);
    setClassroomDeleteStep(1);
    setClassroomDeleteConfirmation("");
    setShowClassroomDelete(true);
  }

  function closeClassroomDelete() {
    if (deletingClassroom) return;
    setShowClassroomDelete(false);
    setClassroomDeleteStep(1);
    setClassroomDeleteConfirmation("");
  }

  async function onDeleteClassroom() {
    if (!classroom || classroomDeleteConfirmation !== classroom.name) return;
    setDeletingClassroom(true);
    setError(null);
    try {
      await deleteClassroom(classroomId);
      space?.remove(classroomId);
      router.replace(APP_ROUTES.classrooms);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除课堂失败");
      setDeletingClassroom(false);
      setShowClassroomDelete(false);
    }
  }

  function openAnnouncementEditor(announcement?: ClassroomAnnouncementSummary) {
    setEditingAnnouncement(announcement ?? null);
    setPreview(false);
    setAnnouncementTitle(announcement?.title ?? draft?.title ?? "");
    setAnnouncementContent(announcement?.content ?? draft?.content ?? "");
    setShowAnnouncementEditor(true);
  }

  function dismissEditor() {
    if (!editingAnnouncement) {
      const hasDraft = announcementTitle.trim() || announcementContent.trim();
      space?.saveDraft(
        classroomId,
        hasDraft
          ? { title: announcementTitle, content: announcementContent }
          : undefined,
      );
      if (hasDraft) setMessage("草稿已暂存，离开课堂板块或刷新页面后会清除");
    }
    closeAnnouncementEditor();
  }
  function closeAnnouncementEditor() {
    setShowAnnouncementEditor(false);
    setEditingAnnouncement(null);
    setAnnouncementTitle("");
    setAnnouncementContent("");
  }

  async function saveAnnouncement(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!announcementTitle.trim() || !announcementContent.trim()) {
      setError("请填写公告标题和内容");
      return;
    }
    setSavingAnnouncement(true);
    setError(null);
    try {
      const result = editingAnnouncement
        ? await updateClassroomAnnouncement(
            classroomId,
            editingAnnouncement.id,
            {
              title: announcementTitle.trim(),
              content: announcementContent.trim(),
            },
          )
        : await createClassroomAnnouncement(classroomId, {
            title: announcementTitle.trim(),
            content: announcementContent.trim(),
          });
      setClassroom((current) =>
        current
          ? {
              ...current,
              announcements: editingAnnouncement
                ? current.announcements.map((announcement) =>
                    announcement.id === result.announcement.id
                      ? result.announcement
                      : announcement,
                  )
                : [result.announcement, ...current.announcements],
            }
          : current,
      );
      if (!editingAnnouncement) space?.saveDraft(classroomId);
      expand(result.announcement.id);
      setQuery("");
      setSearching(false);
      setMessage(editingAnnouncement ? "公告已更新" : "公告已发布");
      closeAnnouncementEditor();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "保存公告失败");
    } finally {
      setSavingAnnouncement(false);
    }
  }

  async function onDeleteAnnouncement(
    announcement: ClassroomAnnouncementSummary,
  ) {
    setError(null);
    try {
      await deleteClassroomAnnouncement(classroomId, announcement.id);
      setClassroom((current) =>
        current
          ? {
              ...current,
              announcements: current.announcements.filter(
                (item) => item.id !== announcement.id,
              ),
            }
          : current,
      );
      expand(null);
      setMessage("公告已删除");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "删除公告失败");
    }
  }

  if (loading) {
    return (
      <div className="workspace classroom-detail-workspace">
        <div className="course-placeholder skeleton-block" />
        <SkeletonRows count={5} />
      </div>
    );
  }
  if (!classroom) {
    return (
      <div className="workspace classroom-detail-workspace">
        <p className="classroom-missing">{error ?? "课堂不存在"}</p>
      </div>
    );
  }

  const filteredDecks = decks.filter((deck) =>
    normalizedQuery ? deck.title.toLowerCase().includes(normalizedQuery) : true,
  );
  const filteredExercises = exercises.filter((exercise) =>
    normalizedQuery
      ? exercise.title.toLowerCase().includes(normalizedQuery)
      : true,
  );
  const filteredFiles = files.filter((file) =>
    normalizedQuery
      ? file.filename.toLowerCase().includes(normalizedQuery)
      : true,
  );
  const filteredAnnouncements = classroom.announcements.filter(
    (announcement) =>
      normalizedQuery
        ? `${announcement.title} ${announcement.content}`
            .toLowerCase()
            .includes(normalizedQuery)
        : true,
  );

  const pendingReviews = exercises.reduce(
    (n, exercise) => n + (exercise.canManage ? exercise.pendingReviewCount : 0),
    0,
  );
  const firstDeck = decks.find((d) => d.id === preferred) ?? decks[0];
  const members = classroom.members?.filter(({ user }) =>
    (user.displayName + " " + user.username)
      .toLowerCase()
      .includes(normalizedQuery),
  );
  const tabs = [
    ["announcements", "公告", Megaphone, filteredAnnouncements.length],
    ["teaching", "课件", Presentation, filteredDecks.length],
    ["exercises", "练习", NotebookPen, filteredExercises.length],
    ["files", "文件", Folder, filteredFiles.length],
    ["members", "成员", Users, members?.length ?? 0],
  ] as const;
  const selected = tabs.find((item) => item[0] === tab) ?? tabs[0];
  return (
    <div className="workspace classroom-detail-workspace">
      <header
        className="lesson-cover"
        data-long={
          classroom.name.length > 10 ||
          (classroom.description?.length ?? 0) > 18
        }
      >
        <LessonArt name={classroom.name} />
        <div className="lesson-heading">
          <h1>{classroom.name}</h1>
          <ClassroomRoleBadge role={classroom.role} />
        </div>
        <div className="lesson-meta">
          {classroom.description && <span>{classroom.description}</span>}
          <span>
            <Users aria-hidden="true" />
            {classroom.studentCount + classroom.teacherCount} 人
          </span>
        </div>
        <div className="lesson-actions">
          {firstDeck ? (
            <div className="lesson-launch">
              <ButtonLink
                render={<Link href={teachingPresent(firstDeck.id)} />}
                title={firstDeck.title}
              >
                <Play />
                {classroom.canEditContent ? "开始授课" : "查看课件"}
              </ButtonLink>
              {decks.length > 1 && (
                <DropdownMenu>
                  <DropdownMenuTrigger
                    render={<Button aria-label="选择课件" title="选择课件" />}
                  >
                    <ChevronDown />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="center"
                    className="lesson-options"
                  >
                    {decks.map((deck) => (
                      <DropdownMenuItem
                        key={deck.id}
                        onClick={() => rememberDeck(deck.id)}
                        render={<Link href={teachingPresent(deck.id)} />}
                      >
                        <Presentation />
                        <span>
                          {deck.id === firstDeck.id ? "✓ " : ""}
                          {deck.title}
                        </span>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
            </div>
          ) : pending.includes("teaching") ? (
            <span className="skeleton-block launch-placeholder" />
          ) : classroom.canEditContent && !failed.includes("teaching") ? (
            <ButtonLink
              render={<Link href={classroomTeachingNew(classroomId)} />}
            >
              <Plus />
              新建课件
            </ButtonLink>
          ) : null}
          {classroom.canEditClassroom && (
            <Button
              variant="secondary"
              size="icon"
              title="编辑课堂"
              aria-label="编辑课堂"
              onClick={openClassroomEditor}
            >
              <Pencil />
            </Button>
          )}
        </div>
        {firstDeck && decks.length > 1 && (
          <div className="lesson-current-title">
            当前课件　{firstDeck.title}
          </div>
        )}
      </header>
      <FeedbackNotice notice={errorNotice} tone="error" />
      <FeedbackNotice notice={messageNotice} tone="success" />

      <Tabs
        value={tab}
        onValueChange={(value) => selectTab(value as ClassroomTab)}
      >
        <TabsList
          className="classroom-tabs"
          aria-label="课堂内容"
          variant="line"
        >
          {tabs.map(([value, label, Icon, count]) =>
            value === "members" && !classroom.canManageMembers ? null : (
              <TabsTrigger
                value={value}
                key={value}
                title={label + " " + count}
                aria-label={label}
              >
                <Icon aria-hidden="true" />
                {label}
                {value === "exercises" && pendingReviews > 0 && (
                  <span
                    className="pending-reviews"
                    title={pendingReviews + " 份待批改"}
                  >
                    {pendingReviews}
                  </span>
                )}
              </TabsTrigger>
            ),
          )}
        </TabsList>
        <TabsContent value={tab}>
          <div className="classroom-content-toolbar">
            {searching ? (
              <div className="lesson-query">
                <ClassroomSearch
                  autoFocus
                  placeholder={"搜索" + selected[1]}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      setSearching(false);
                      setQuery("");
                    }
                  }}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="关闭搜索"
                  onClick={() => {
                    setQuery("");
                    setSearching(false);
                  }}
                >
                  <X />
                </Button>
              </div>
            ) : (
              <>
                <h2>课堂{selected[1]}</h2>
                {!pending.includes(tab) && !failed.includes(tab) && (
                  <span className="lesson-count">{selected[3]}</span>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={"搜索" + selected[1]}
                  title={"搜索" + selected[1]}
                  className="lesson-search-open"
                  onClick={() => setSearching(true)}
                >
                  <Search />
                </Button>
              </>
            )}
            {classroom.canEditContent && tab === "announcements" ? (
              <Button
                aria-label={draft ? "继续编辑" : "发布公告"}
                variant="secondary"
                className="compose-lesson"
                onClick={() => openAnnouncementEditor()}
                title={draft ? "继续编辑" : "发布公告"}
                type="button"
              >
                <Plus aria-hidden="true" className="button-icon" />
                <span>{draft ? "继续编辑" : "发布公告"}</span>
              </Button>
            ) : null}
            {classroom.canEditContent && tab === "teaching" ? (
              <ButtonLink
                aria-label="创建课件"
                className="mobile-icon-action"
                render={<Link href={classroomTeachingNew(classroomId)} />}
                title="创建课件"
              >
                <Plus aria-hidden="true" className="button-icon" />
                <span className="classroom-action-label">创建课件</span>
              </ButtonLink>
            ) : null}
            {classroom.canEditContent && tab === "exercises" ? (
              <ButtonLink
                aria-label="创建练习"
                className="mobile-icon-action"
                render={<Link href={classroomExerciseNew(classroomId)} />}
                title="创建练习"
              >
                <Plus aria-hidden="true" className="button-icon" />
                <span className="classroom-action-label">创建练习</span>
              </ButtonLink>
            ) : null}
            {tab === "files" ? (
              <span className="classroom-section-caption">
                课堂文件已用 {formatFileSize(classroom.storageUsedBytes)} / 上限{" "}
                {formatFileSize(classroom.storageQuotaBytes)}
              </span>
            ) : null}
            {classroom.canEditContent && tab === "files" ? (
              <>
                <Button
                  aria-label={uploading ? "正在上传文件" : "上传文件"}
                  className="classroom-upload-button mobile-icon-action"
                  disabled={
                    pending.includes("files") ||
                    failed.includes("files") ||
                    uploading ||
                    classroom.storageUsedBytes >= classroom.storageQuotaBytes
                  }
                  onClick={() => fileInputRef.current?.click()}
                  title={uploading ? "上传中" : "上传文件"}
                  type="button"
                >
                  <Upload aria-hidden="true" className="button-icon" />
                  <span className="classroom-action-label">
                    {uploading ? "上传中" : "上传文件"}
                  </span>
                </Button>
                <input
                  className="classroom-upload-input"
                  disabled={uploading}
                  multiple
                  onChange={(event) => void onUpload(event)}
                  ref={fileInputRef}
                  type="file"
                />
              </>
            ) : null}
          </div>
          {pending.includes(tab) ? (
            <SkeletonRows count={4} />
          ) : failed.includes(tab) ? (
            <ClassroomEmpty title="暂时无法加载" detail="请刷新页面重试。" />
          ) : (
            <>
              {tab === "announcements" ? (
                <section
                  aria-label="课堂公告"
                  className="classroom-announcement-list"
                >
                  {filteredAnnouncements.map((announcement, index) => {
                    const expanded =
                      opened === null
                        ? index === 0
                        : opened === announcement.id;
                    return (
                      <article
                        className="classroom-announcement"
                        key={announcement.id}
                      >
                        <header>
                          <div>
                            <h2>
                              <button
                                type="button"
                                aria-expanded={expanded}
                                onClick={() =>
                                  expand(expanded ? "" : announcement.id)
                                }
                              >
                                <span className="notice-stamp">
                                  <Megaphone />
                                </span>
                                {announcement.title}
                                <ChevronDown />
                              </button>
                            </h2>
                            <small>
                              <span
                                className="notice-avatar"
                                aria-hidden="true"
                              >
                                {announcement.author.avatarUrl ? (
                                  <img
                                    alt=""
                                    loading="lazy"
                                    src={apiResourceUrl(
                                      announcement.author.avatarUrl,
                                    )}
                                  />
                                ) : (
                                  announcement.author.displayName.slice(0, 1)
                                )}
                              </span>
                              <UserProfileLink
                                compactBadges
                                user={announcement.author}
                              />{" "}
                              · {formatDateTime(announcement.createdAt)}
                              {announcement.updatedAt !== announcement.createdAt
                                ? " · 已编辑"
                                : ""}
                            </small>
                          </div>
                        </header>
                        {expanded && (
                          <>
                            <p>{announcement.content}</p>
                            {classroom.canEditContent ? (
                              <div className="classroom-announcement-actions">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() =>
                                    openAnnouncementEditor(announcement)
                                  }
                                  title="编辑公告"
                                  type="button"
                                >
                                  <Pencil aria-hidden="true" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="classroom-danger-action"
                                  onClick={() =>
                                    setDeletion({
                                      kind: "公告",
                                      name: announcement.title,
                                      run: () =>
                                        onDeleteAnnouncement(announcement),
                                    })
                                  }
                                  title="删除公告"
                                  type="button"
                                >
                                  <Trash2 aria-hidden="true" />
                                </Button>
                              </div>
                            ) : null}
                          </>
                        )}
                      </article>
                    );
                  })}
                  {filteredAnnouncements.length === 0 ? (
                    normalizedQuery ? (
                      <ClassroomEmpty
                        detail="换个关键词试试。"
                        title="没有匹配的公告"
                      />
                    ) : (
                      <ClassroomEmpty
                        detail={
                          classroom.canEditContent
                            ? "发布第一条课堂通知。"
                            : "教师尚未发布课堂通知。"
                        }
                        title="暂无公告"
                      />
                    )
                  ) : null}
                </section>
              ) : null}

              {tab === "teaching" ? (
                <section className="classroom-resource-list">
                  {filteredDecks.map((deck) => (
                    <article className="classroom-resource-row" key={deck.id}>
                      <LessonArt name={classroom.name} />
                      <span className="classroom-resource-main">
                        <Link
                          className="classroom-resource-link"
                          href={teachingPresent(deck.id)}
                        >
                          {deck.title}
                        </Link>
                        <small>
                          <UserProfileLink
                            compactBadges
                            user={deck.createdBy}
                          />{" "}
                          · {formatRelativeTime(deck.updatedAt)}
                        </small>
                      </span>
                      {deck.canEdit ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`${deck.title}的更多操作`}
                              />
                            }
                          >
                            <MoreHorizontal aria-hidden="true" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem
                              render={<Link href={teachingEdit(deck.id)} />}
                            >
                              编辑课件
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              variant="destructive"
                              onClick={() =>
                                setDeletion({
                                  kind: "课件",
                                  name: deck.title,
                                  run: () => onDeleteDeck(deck),
                                })
                              }
                            >
                              <Trash2 aria-hidden="true" />
                              删除课件
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </article>
                  ))}
                  {filteredDecks.length === 0 ? (
                    normalizedQuery ? (
                      <ClassroomEmpty
                        detail="换个关键词试试。"
                        title="没有匹配的课件"
                      />
                    ) : (
                      <ClassroomEmpty
                        detail={
                          classroom.canEditContent
                            ? "创建第一份课件，课堂学生即可查看。"
                            : "教师尚未发布课件。"
                        }
                        title="暂无课件"
                      />
                    )
                  ) : null}
                </section>
              ) : null}

              {tab === "exercises" ? (
                <section className="classroom-resource-list">
                  {filteredExercises.map((exercise) => (
                    <article
                      className="classroom-resource-row"
                      key={exercise.id}
                    >
                      <NotebookPen className="lesson-resource-icon" />
                      <span className="classroom-resource-main">
                        <Link
                          className="classroom-resource-link"
                          href={exerciseDetail(exercise.id)}
                        >
                          {exercise.title}
                        </Link>
                        <small>
                          {exercise.canManage ? (
                            <>
                              {exercise.questionCount} 题 ·{" "}
                              {exercise.submissionCount} 份提交 ·{" "}
                              {exercise.pendingReviewCount} 份待批改 ·{" "}
                              {formatRelativeTime(exercise.updatedAt)}
                            </>
                          ) : (
                            <>
                              {studentProgress(exercise)} ·{" "}
                              {exercise.questionCount} 题
                            </>
                          )}
                          {exercise.dueAt &&
                            " · 截止 " + formatDateTime(exercise.dueAt)}
                        </small>
                      </span>
                      {exercise.canManage ? (
                        <span className="classroom-row-actions">
                          <ButtonLink
                            variant="ghost"
                            size="sm"
                            render={<Link href={exerciseEdit(exercise.id)} />}
                          >
                            {exercise.submissionCount > 0 ? "查看题目" : "编辑"}
                          </ButtonLink>
                          <ButtonLink
                            variant="ghost"
                            size="sm"
                            render={
                              <Link href={exerciseSubmissions(exercise.id)} />
                            }
                          >
                            批改
                          </ButtonLink>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="classroom-danger-action"
                            onClick={() =>
                              setDeletion({
                                kind: "练习",
                                name: exercise.title,
                                run: () => onDeleteExercise(exercise),
                              })
                            }
                            title="删除练习"
                            type="button"
                          >
                            <Trash2 aria-hidden="true" />
                          </Button>
                        </span>
                      ) : null}
                    </article>
                  ))}
                  {filteredExercises.length === 0 ? (
                    normalizedQuery ? (
                      <ClassroomEmpty
                        detail="换个关键词试试。"
                        title="没有匹配的练习"
                      />
                    ) : (
                      <ClassroomEmpty
                        detail={
                          classroom.canEditContent
                            ? "创建练习后，只有本课堂学生可以作答。"
                            : "教师尚未发布练习。"
                        }
                        title="暂无练习"
                      />
                    )
                  ) : null}
                </section>
              ) : null}

              {tab === "files" ? (
                <section className="classroom-resource-list">
                  {filteredFiles.map((file) => (
                    <article className="classroom-resource-row" key={file.id}>
                      <span className="classroom-resource-main">
                        <button
                          className="classroom-resource-link"
                          onClick={() =>
                            setPreviewFile({
                              id: file.id,
                              filename: file.filename,
                              mimeType: file.mimeType,
                              sizeBytes: file.sizeBytes,
                              downloadPath: file.url,
                              imagePath: `${file.url}?inline=1`,
                              previewPath: `/classrooms/${classroomId}/files/${file.id}/preview`,
                            })
                          }
                          type="button"
                        >
                          {file.filename}
                        </button>
                        <small>
                          {formatFileSize(file.sizeBytes)} ·{" "}
                          {formatDateTime(file.createdAt)}
                        </small>
                      </span>
                      <ButtonLink
                        variant="ghost"
                        size="icon"
                        render={<a href={apiResourceUrl(file.url)} />}
                        title="下载"
                      >
                        <Download aria-hidden="true" />
                      </ButtonLink>
                      {classroom.canEditContent ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="classroom-danger-action"
                          onClick={() =>
                            setDeletion({
                              kind: "文件",
                              name: file.filename,
                              run: () => onDeleteFile(file),
                            })
                          }
                          title="删除"
                          type="button"
                        >
                          <Trash2 aria-hidden="true" />
                        </Button>
                      ) : null}
                    </article>
                  ))}
                  {filteredFiles.length === 0 ? (
                    normalizedQuery ? (
                      <ClassroomEmpty
                        detail="换个关键词试试。"
                        title="没有匹配的文件"
                      />
                    ) : (
                      <ClassroomEmpty
                        detail={
                          classroom.canEditContent
                            ? "上传 PDF、PPT 或其他课堂资料供学生下载。"
                            : "教师尚未上传课堂文件。"
                        }
                        title="暂无文件"
                      />
                    )
                  ) : null}
                </section>
              ) : null}

              {tab === "members" && classroom.canManageMembers ? (
                <section className="classroom-members-panel">
                  <p className="classroom-member-summary">
                    {classroom.teacherCount} 位教师 · {classroom.studentCount}{" "}
                    位学生
                  </p>
                  <div className="classroom-member-list">
                    {members?.map((member) => (
                      <div
                        className="classroom-member-row"
                        key={member.user.id}
                      >
                        <span>
                          <UserProfileLink compactBadges user={member.user} />
                          <small>@{member.user.username}</small>
                        </span>
                        <ClassroomSelect<ClassroomMemberRole | "remove">
                          label={`${member.user.displayName}的课堂角色`}
                          roleTag={member.role}
                          onChange={(role) =>
                            void changeMember(member.user.id, role)
                          }
                          value={member.role}
                          options={[
                            { value: "teacher", label: "教师" },
                            { value: "student", label: "学生" },
                            { value: "remove", label: "移出课堂" },
                          ]}
                        />
                      </div>
                    ))}
                  </div>
                  {normalizedQuery && !members?.length && (
                    <p className="classroom-add-members-empty">
                      没有匹配的课堂成员
                    </p>
                  )}
                  {pending.includes("directory") ? (
                    <SkeletonRows count={2} />
                  ) : addableUsers.length ? (
                    <div className="classroom-add-members">
                      <h3>添加成员</h3>
                      <div className="classroom-member-filters">
                        <ClassroomSearch
                          aria-label="搜索可添加成员"
                          onChange={(event) =>
                            setMemberQuery(event.target.value)
                          }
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
                      {matchingUsers.length ? (
                        matchingUsers.map((user) => (
                          <div className="classroom-member-row" key={user.id}>
                            <span>
                              <IdentityName user={user} />
                            </span>
                            <div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  void changeMember(user.id, "student")
                                }
                                type="button"
                              >
                                添加为学生
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() =>
                                  void changeMember(user.id, "teacher")
                                }
                                type="button"
                              >
                                添加为教师
                              </Button>
                            </div>
                          </div>
                        ))
                      ) : (
                        <p className="classroom-add-members-empty">
                          没有匹配的成员，调整标签或搜索词试试。
                        </p>
                      )}
                    </div>
                  ) : null}
                </section>
              ) : null}
            </>
          )}
        </TabsContent>
      </Tabs>

      {showClassroomEditor ? (
        <ClassroomDialog
          className="classroom-editor-modal"
          onClose={() => setShowClassroomEditor(false)}
          busy={savingClassroom}
        >
          <form
            className="classroom-dialog-form"
            onSubmit={(event) => void saveClassroom(event)}
          >
            <div className="classroom-dialog-head">
              <DialogTitle>编辑课堂</DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                disabled={savingClassroom}
                onClick={() => setShowClassroomEditor(false)}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="classroom-announcement-form">
              <label className="classroom-field">
                课堂名称
                <Input
                  autoFocus
                  maxLength={120}
                  onChange={(event) => setClassroomName(event.target.value)}
                  value={classroomName}
                />
              </label>
              <label className="classroom-field">
                课堂说明
                <Textarea
                  maxLength={500}
                  onChange={(event) =>
                    setClassroomDescription(event.target.value)
                  }
                  rows={4}
                  value={classroomDescription}
                />
              </label>
              <div className="classroom-editor-danger">
                <span className="muted">
                  删除课堂将永久移除其中的课件、练习、文件和公告。
                </span>
                <Button
                  variant="destructive"
                  disabled={savingClassroom}
                  onClick={openClassroomDelete}
                  type="button"
                >
                  <Trash2 aria-hidden="true" className="button-icon" />
                  删除课堂
                </Button>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="secondary"
                disabled={savingClassroom}
                onClick={() => setShowClassroomEditor(false)}
                type="button"
              >
                取消
              </Button>
              <Button type="submit" disabled={savingClassroom}>
                {savingClassroom ? "保存中" : "保存课堂"}
              </Button>
            </DialogFooter>
          </form>
        </ClassroomDialog>
      ) : null}

      {showClassroomDelete ? (
        <ClassroomDialog
          className="classroom-delete-modal"
          onClose={closeClassroomDelete}
          busy={deletingClassroom}
        >
          <section className="classroom-dialog-form">
            <div className="classroom-dialog-head">
              <DialogTitle>
                {classroomDeleteStep === 1 ? "删除课堂？" : "再次确认删除"}
              </DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                disabled={deletingClassroom}
                onClick={closeClassroomDelete}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="classroom-delete-body">
              {classroomDeleteStep === 1 ? (
                <>
                  <div className="classroom-delete-warning">
                    <strong>此操作无法撤销</strong>
                    <span>
                      {`将永久删除课堂“${classroom.name}”，包括 ${decks.length} 份课件、${exercises.length} 个练习、${files.length} 份课堂文件和 ${classroom.announcements.length} 条公告，练习的提交记录一并移除。`}
                    </span>
                  </div>
                  <p className="muted">
                    课堂文件会同时从对象存储中删除并释放占用空间，全部成员将失去访问。
                  </p>
                </>
              ) : (
                <label className="classroom-field">
                  输入课堂名称“{classroom.name}”以确认
                  <Input
                    autoFocus
                    disabled={deletingClassroom}
                    onChange={(event) =>
                      setClassroomDeleteConfirmation(event.target.value)
                    }
                    value={classroomDeleteConfirmation}
                  />
                </label>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="secondary"
                disabled={deletingClassroom}
                onClick={
                  classroomDeleteStep === 1
                    ? closeClassroomDelete
                    : () => {
                        setClassroomDeleteStep(1);
                        setClassroomDeleteConfirmation("");
                      }
                }
                type="button"
              >
                {classroomDeleteStep === 1 ? "取消" : "返回"}
              </Button>
              {classroomDeleteStep === 1 ? (
                <Button
                  variant="destructive"
                  onClick={() => setClassroomDeleteStep(2)}
                  type="button"
                >
                  继续删除
                </Button>
              ) : (
                <Button
                  variant="destructive"
                  disabled={
                    deletingClassroom ||
                    classroomDeleteConfirmation !== classroom.name
                  }
                  onClick={() => void onDeleteClassroom()}
                  type="button"
                >
                  {deletingClassroom ? "正在删除…" : "永久删除"}
                </Button>
              )}
            </DialogFooter>
          </section>
        </ClassroomDialog>
      ) : null}

      {deletion && (
        <ClassroomDialog
          busy={removing}
          onClose={() => setDeletion(null)}
          className="classroom-remove-modal"
        >
          <DialogTitle>删除{deletion.kind}？</DialogTitle>
          <p>
            “{deletion.name}”将被永久删除。
            {deletion.kind === "练习" && "题目与全部提交记录也会被删除。"}
            此操作无法撤销。
          </p>
          <DialogFooter>
            <Button
              disabled={removing}
              variant="secondary"
              onClick={() => setDeletion(null)}
            >
              取消
            </Button>
            <Button
              variant="destructive"
              disabled={removing}
              onClick={async () => {
                setRemoving(true);
                try {
                  await deletion.run();
                } finally {
                  setRemoving(false);
                  setDeletion(null);
                }
              }}
            >
              {removing ? "删除中" : "删除" + deletion.kind}
            </Button>
          </DialogFooter>
        </ClassroomDialog>
      )}
      {showAnnouncementEditor ? (
        <ClassroomDialog
          className="classroom-announcement-modal"
          onClose={dismissEditor}
          busy={savingAnnouncement}
        >
          <form
            className="classroom-dialog-form"
            onSubmit={(event) => void saveAnnouncement(event)}
          >
            <div className="classroom-dialog-head">
              <DialogTitle>
                {editingAnnouncement ? "编辑公告" : "发布公告"}
              </DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                disabled={savingAnnouncement}
                onClick={dismissEditor}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="notice-target">
              <LessonArt name={classroom.name} />
              <div>
                <strong>{classroom.name}</strong>
                <small>
                  全体成员 · {classroom.studentCount + classroom.teacherCount}{" "}
                  人
                </small>
              </div>
            </div>
            {preview ? (
              <article className="notice-preview">
                <h2>{announcementTitle || "未命名"}</h2>
                <p>{announcementContent}</p>
              </article>
            ) : (
              <div className="classroom-announcement-form">
                <label className="classroom-field">
                  公告标题
                  <Input
                    autoFocus
                    maxLength={120}
                    onChange={(event) =>
                      setAnnouncementTitle(event.target.value)
                    }
                    value={announcementTitle}
                  />
                </label>
                <label className="classroom-field">
                  公告内容
                  <Textarea
                    maxLength={5000}
                    onChange={(event) =>
                      setAnnouncementContent(event.target.value)
                    }
                    rows={8}
                    value={announcementContent}
                  />
                  <small>{announcementContent.length} / 5000</small>
                </label>
              </div>
            )}
            <DialogFooter>
              <Button
                variant="ghost"
                type="button"
                disabled={savingAnnouncement}
                onClick={() => setPreview((v) => !v)}
              >
                {preview ? "返回编辑" : "预览"}
              </Button>
              <Button
                variant="secondary"
                disabled={savingAnnouncement}
                onClick={dismissEditor}
                type="button"
              >
                {!editingAnnouncement &&
                (announcementTitle || announcementContent)
                  ? "保存草稿"
                  : "取消"}
              </Button>
              <Button type="submit" disabled={savingAnnouncement}>
                {savingAnnouncement
                  ? "保存中"
                  : editingAnnouncement
                    ? "保存公告"
                    : "发布公告"}
              </Button>
            </DialogFooter>
          </form>
        </ClassroomDialog>
      ) : null}
      <UploadTaskToast
        onCancel={cancelUpload}
        onDismiss={(id) => {
          retryFiles.current.delete(id);
          dismissUpload(id);
        }}
        onRetry={
          uploading
            ? undefined
            : (id) => {
                const file = retryFiles.current.get(id);
                if (!file) return;
                retryFiles.current.delete(id);
                dismissUpload(id);
                void uploadBatch([file]);
              }
        }
        tasks={uploadTasks}
      />
      <AssetPreviewDialog
        asset={previewFile}
        onClose={() => setPreviewFile(null)}
      />
    </div>
  );
}

function studentProgress(item: ExerciseSetSummary) {
  const ended = !!item.dueAt && Date.parse(item.dueAt) < Date.now();
  const upcoming = !!item.openAt && Date.parse(item.openAt) > Date.now();
  if (item.latestSubmissionStatus === "not_started")
    return ended ? "已截止，未交" : upcoming ? "未开放" : "待提交";
  const status =
    item.latestScore == null
      ? submissionStatusLabel(item.latestSubmissionStatus)
      : "已批改 " + item.latestScore + "/" + item.maxScore;
  return (
    status +
    (item.allowMultipleSubmissions && !ended && !upcoming ? " · 可重做" : "")
  );
}
function ClassroomEmpty({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="empty-panel classroom-empty">
      <strong>{title}</strong>
      <span>{detail}</span>
    </div>
  );
}

function formatFileSize(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}
