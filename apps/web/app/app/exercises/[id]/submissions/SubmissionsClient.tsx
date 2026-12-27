"use client";

import Link from "next/link";
import { FormEvent, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Search,
} from "lucide-react";
import {
  getExerciseSet,
  gradeSubmission,
  listSubmissions,
  SubmissionSummary,
} from "@/lib/api";
import { UserProfileLink } from "@/components/UserProfileLink";
import {
  formatRelativeTime,
  questionTypeLabel,
  submissionStatusLabel,
} from "@/lib/labels";
import { classroomDetail } from "@/lib/routes";
import { AutoTextarea } from "@/components/AutoTextarea";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";

export function SubmissionsClient({
  exerciseSetId,
}: {
  exerciseSetId: string;
}) {
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [scores, setScores] = useState<Record<string, number | "">>({});
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"pending" | "graded">("pending");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exerciseTitle, setExerciseTitle] = useState("练习");
  const [classroomId, setClassroomId] = useState("");
  const [mobilePane, setMobilePane] = useState<"queue" | "detail">("queue");

  const filteredSubmissions = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return submissions.filter((submission) => {
      const matchesQuery = normalizedQuery
        ? submission.user.displayName.toLowerCase().includes(normalizedQuery) ||
          submission.user.username.toLowerCase().includes(normalizedQuery)
        : true;
      const matchesFilter =
        (filter === "graded" && submission.status === "graded") ||
        (filter === "pending" && submission.status !== "graded");
      return matchesQuery && matchesFilter;
    });
  }, [filter, query, submissions]);

  const selectedSubmission = useMemo(
    () =>
      filteredSubmissions.find((submission) => submission.id === selectedId) ??
      filteredSubmissions[0] ??
      null,
    [filteredSubmissions, selectedId],
  );
  const pendingCount = submissions.filter(
    (submission) => submission.status !== "graded",
  ).length;
  const selectedIndex = selectedSubmission
    ? filteredSubmissions.findIndex(
        (submission) => submission.id === selectedSubmission.id,
      )
    : -1;
  const nextPending =
    filter === "pending" && filteredSubmissions.length > 1
      ? filteredSubmissions[(selectedIndex + 1) % filteredSubmissions.length]
      : null;
  const unscoredCount =
    selectedSubmission?.answers.filter(
      (answer) =>
        scores[answer.id] === "" ||
        (scores[answer.id] === undefined && answer.score === null),
    ).length ?? 0;

  async function load() {
    const [result, exerciseResult] = await Promise.all([
      listSubmissions(exerciseSetId),
      getExerciseSet(exerciseSetId),
    ]);
    setExerciseTitle(exerciseResult.exerciseSet.title);
    setClassroomId(exerciseResult.exerciseSet.classroomId);
    setSubmissions(result.submissions);
    setSelectedId((current) => {
      if (
        current &&
        result.submissions.some((submission) => submission.id === current)
      ) {
        return current;
      }

      return result.submissions[0]?.id ?? null;
    });
  }

  useEffect(() => {
    load()
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "加载提交失败");
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [exerciseSetId]);

  useEffect(() => {
    function switchSubmission(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, button, a")) return;
      if (event.key !== "j" && event.key !== "k") return;
      event.preventDefault();
      const delta = event.key === "j" ? 1 : -1;
      const next = filteredSubmissions[selectedIndex + delta];
      if (next) setSelectedId(next.id);
    }
    window.addEventListener("keydown", switchSubmission);
    return () => window.removeEventListener("keydown", switchSubmission);
  }, [filteredSubmissions, selectedIndex]);

  async function onGrade(
    event: FormEvent<HTMLFormElement>,
    submission: SubmissionSummary,
  ) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (unscoredCount > 0) {
      setError(`还有 ${unscoredCount} 道题未评分`);
      return;
    }
    setSaving(true);

    try {
      await gradeSubmission(submission.id, {
        feedback: feedback[submission.id],
        answers: submission.answers.map((answer) => ({
          answerId: answer.id,
          score: Number(scores[answer.id] ?? answer.score ?? 0),
          feedback: feedback[answer.id],
        })),
      });
      setMessage("批改已保存");
      await load();
      if (nextPending) setSelectedId(nextPending.id);
      else if (filter === "pending") setMobilePane("queue");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "批改失败");
    } finally {
      setSaving(false);
    }
  }

  function selectSubmission(submissionId: string) {
    setSelectedId(submissionId);
    setMobilePane("detail");
  }

  return (
    <div className="workspace review-page">
      <Link
        className="page-back-link"
        href={classroomDetail(classroomId, "exercises")}
      >
        <ArrowLeft aria-hidden="true" />
        返回练习列表
      </Link>
      <section className="page-head">
        <div>
          <p className="page-eyebrow">练习管理</p>
          <h1>{exerciseTitle} · 提交批改</h1>
          <p className="muted">
            {submissions.length > 0
              ? `共 ${submissions.length} 份提交，选择成员后逐题评分并填写反馈。`
              : "查看成员提交，并在收到作答后完成评分与反馈。"}
          </p>
        </div>
      </section>

      {error ? <p className="error-text">{error}</p> : null}
      {message ? <p className="success-text">{message}</p> : null}

      <section className={`review-workspace mobile-review-${mobilePane}`}>
        <aside
          className={`review-queue ${
            mobilePane === "queue" ? "mobile-pane-active" : ""
          }`}
        >
          <div className="panel-head compact">
            <div>
              <h2>提交队列</h2>
              {!loading && (
                <span className="muted">
                  {pendingCount} 份待批改 · 共 {submissions.length} 份
                </span>
              )}
            </div>
          </div>
          {submissions.length > 0 && (
            <progress
              className="review-progress"
              aria-label="批改进度"
              value={submissions.length - pendingCount}
              max={submissions.length}
            />
          )}
          <div className="review-queue-tools">
            <label className="search-field compact-search-field">
              <Search aria-hidden="true" />
              <Input
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索成员"
                value={query}
              />
            </label>
            <div className="segmented-control" aria-label="提交状态筛选">
              <Button
                variant="ghost"
                size="sm"
                className={filter === "pending" ? "active" : ""}
                onClick={() => setFilter("pending")}
                type="button"
              >
                待批改
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={filter === "graded" ? "active" : ""}
                onClick={() => setFilter("graded")}
                type="button"
              >
                已批改
              </Button>
            </div>
          </div>
          <div className="submission-list">
            {filteredSubmissions.map((submission) => (
              <div
                className={`submission-row ${
                  selectedSubmission?.id === submission.id ? "active" : ""
                }`}
                key={submission.id}
                onClick={() => selectSubmission(submission.id)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectSubmission(submission.id);
                  }
                }}
                role="button"
                tabIndex={0}
              >
                <span>
                  <strong>
                    <UserProfileLink
                      className="user-profile-link"
                      compactBadges
                      user={submission.user}
                    />
                  </strong>
                  <small>{formatRelativeTime(submission.submittedAt)}</small>
                </span>
                <em>{submissionStatusLabel(submission.status)}</em>
                <b>
                  {submission.score === null
                    ? `-/${submission.maxScore}`
                    : `${submission.score}/${submission.maxScore}`}
                </b>
              </div>
            ))}
            {loading ? (
              <div
                className="skeleton-block review-loading"
                role="status"
                aria-label="正在加载提交"
              />
            ) : filteredSubmissions.length === 0 ? (
              <div className="empty-panel">
                <strong>
                  {submissions.length === 0 ? "暂无提交" : "没有匹配结果"}
                </strong>
                <span>
                  {submissions.length === 0
                    ? "有成员提交后会出现在这里。"
                    : "调整筛选条件或搜索词。"}
                </span>
              </div>
            ) : null}
          </div>
        </aside>

        <main
          className={`review-detail ${
            mobilePane === "detail" ? "mobile-pane-active" : ""
          }`}
        >
          {loading ? (
            <div className="skeleton-block review-loading" />
          ) : selectedSubmission ? (
            <form
              className="review-form"
              onSubmit={(event) => void onGrade(event, selectedSubmission)}
            >
              <div className="review-detail-head">
                <div>
                  <button
                    className="review-mobile-back"
                    onClick={() => setMobilePane("queue")}
                    type="button"
                  >
                    <ArrowLeft aria-hidden="true" />
                    提交队列
                  </button>
                  <h2>
                    <UserProfileLink
                      className="user-profile-link"
                      user={selectedSubmission.user}
                    />
                  </h2>
                  <p className="muted">
                    {submissionStatusLabel(selectedSubmission.status)} ·{" "}
                    {selectedSubmission.score === null
                      ? `满分 ${selectedSubmission.maxScore} 分`
                      : `${selectedSubmission.score}/${selectedSubmission.maxScore}`}
                  </p>
                </div>
                <div className="review-detail-actions">
                  <div className="review-switcher" aria-label="切换提交">
                    <button
                      aria-label="上一份提交"
                      disabled={selectedIndex <= 0}
                      onClick={() => {
                        const previous = filteredSubmissions[selectedIndex - 1];
                        if (previous) selectSubmission(previous.id);
                      }}
                      title="上一份（K）"
                      type="button"
                    >
                      <ChevronLeft aria-hidden="true" />
                    </button>
                    <span>
                      {selectedIndex + 1}/{filteredSubmissions.length}
                    </span>
                    <button
                      aria-label="下一份提交"
                      disabled={selectedIndex >= filteredSubmissions.length - 1}
                      onClick={() => {
                        const next = filteredSubmissions[selectedIndex + 1];
                        if (next) selectSubmission(next.id);
                      }}
                      title="下一份（J）"
                      type="button"
                    >
                      <ChevronRight aria-hidden="true" />
                    </button>
                  </div>
                  {unscoredCount > 0 ? (
                    <span className="review-unscored">
                      {unscoredCount} 题未评分
                    </span>
                  ) : null}
                  <Button className="button" disabled={saving} type="submit">
                    <CheckCircle2 aria-hidden="true" className="button-icon" />
                    {saving
                      ? "保存中"
                      : nextPending
                        ? "保存并批改下一份"
                        : "保存批改"}
                  </Button>
                </div>
              </div>

              <div className="review-form-body">
                <div className="answer-review-list">
                  {selectedSubmission.answers.map((answer, index) => (
                    <section className="answer-review" key={answer.id}>
                      <div className="answer-review-head">
                        <div>
                          <span>题目 {index + 1}</span>
                          <h3>
                            {getQuestionText(answer.question?.promptJson)}
                          </h3>
                        </div>
                        <strong>
                          {answer.question
                            ? `${questionTypeLabel(answer.question.type)} · ${answer.question.score} 分`
                            : "题目"}
                        </strong>
                      </div>
                      <div className="answer-body">
                        <span>作答</span>
                        <p>{formatAnswer(answer.answerJson)}</p>
                        {answer.question?.answerJson != null ? (
                          <small>
                            参考答案：{formatAnswer(answer.question.answerJson)}
                          </small>
                        ) : null}
                      </div>
                      <div className="answer-grade-grid">
                        <label className="label">
                          得分
                          <Input
                            className="input"
                            max={answer.question?.score}
                            min={0}
                            onChange={(event) =>
                              setScores((current) => ({
                                ...current,
                                [answer.id]:
                                  event.target.value === ""
                                    ? ""
                                    : Number(event.target.value),
                              }))
                            }
                            type="number"
                            placeholder="未评分"
                            value={scores[answer.id] ?? answer.score ?? ""}
                          />
                        </label>
                        <label className="label">
                          反馈
                          <Input
                            className="input"
                            onChange={(event) =>
                              setFeedback((current) => ({
                                ...current,
                                [answer.id]: event.target.value,
                              }))
                            }
                            value={feedback[answer.id] ?? answer.feedback ?? ""}
                          />
                        </label>
                      </div>
                      {answer.question &&
                        Number.isInteger(answer.question.score) &&
                        answer.question.score > 0 && (
                          <div
                            role="group"
                            aria-label={`第 ${index + 1} 题快捷评分`}
                            className="quick-scores"
                          >
                            {scoreOptions(answer.question.score).map(
                              (value) => (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  key={value}
                                  aria-pressed={
                                    (scores[answer.id] ?? answer.score) ===
                                    value
                                  }
                                  disabled={saving}
                                  onClick={() =>
                                    setScores((current) => ({
                                      ...current,
                                      [answer.id]: value,
                                    }))
                                  }
                                >
                                  {value} 分
                                </Button>
                              ),
                            )}
                          </div>
                        )}
                    </section>
                  ))}
                </div>

                <label className="label">
                  总体反馈
                  <AutoTextarea
                    className="textarea"
                    onChange={(event) =>
                      setFeedback((current) => ({
                        ...current,
                        [selectedSubmission.id]: event.target.value,
                      }))
                    }
                    rows={3}
                    value={
                      feedback[selectedSubmission.id] ??
                      selectedSubmission.feedback ??
                      ""
                    }
                  />
                </label>
              </div>
              <Button
                type="submit"
                className="review-bottom-save"
                disabled={saving}
              >
                <CheckCircle2 aria-hidden="true" />
                {saving
                  ? "保存中"
                  : nextPending
                    ? "保存并批改下一份"
                    : "保存批改"}
              </Button>
            </form>
          ) : (
            <div className="empty-panel">
              <strong>请选择提交</strong>
              <span>左侧队列中选择一份提交后即可批改。</span>
            </div>
          )}
        </main>
      </section>
    </div>
  );
}

function getQuestionText(prompt: unknown): string {
  if (
    prompt &&
    typeof prompt === "object" &&
    "text" in prompt &&
    typeof prompt.text === "string"
  ) {
    return prompt.text || "未命名题目";
  }

  return "未命名题目";
}

function formatAnswer(answer: unknown): string {
  if (Array.isArray(answer)) {
    return answer.join(", ");
  }

  if (typeof answer === "boolean") {
    return answer ? "正确" : "错误";
  }

  if (typeof answer === "string") {
    return answer || "-";
  }

  return JSON.stringify(answer);
}

function scoreOptions(max: number) {
  return [
    0,
    ...Array.from({ length: Math.min(5, max) }, (_, i) => max - i).reverse(),
  ];
}
