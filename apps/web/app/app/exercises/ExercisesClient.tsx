"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Plus, Search } from "lucide-react";
import { ExerciseSetSummary, listExerciseSets } from "@/lib/api";
import {
  formatDateTime,
  formatRelativeTime,
  submissionStatusLabel,
} from "@/lib/labels";
import { APP_ROUTES, exerciseDetail, exerciseSubmissions } from "@/lib/routes";
import { UserProfileLink } from "@/components/UserProfileLink";
import { TableSkeletonRows } from "@/components/system/ProgressiveLoading";
import { Input } from "@/components/ui/input";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  Table,
  TableHeader,
  TableRow,
  TableHead,
  TableBody,
  TableCell,
} from "@/components/ui/table";

type ExerciseFilter = "all" | "not_started" | "submitted" | "graded";

export function ExercisesClient() {
  const router = useRouter();
  const [exerciseSets, setExerciseSets] = useState<ExerciseSetSummary[]>([]);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ExerciseFilter>("all");
  const [error, setError] = useState<string | null>(null);
  const [loadingExercises, setLoadingExercises] = useState(true);

  const filteredExerciseSets = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return exerciseSets.filter((exercise) => {
      const matchesQuery = normalizedQuery
        ? exercise.title.toLowerCase().includes(normalizedQuery)
        : true;
      const matchesFilter =
        filter === "all" ||
        (filter === "submitted" &&
          ["submitted", "auto_graded", "needs_manual_review"].includes(
            exercise.latestSubmissionStatus,
          )) ||
        (filter === "graded" && exercise.latestSubmissionStatus === "graded") ||
        (filter === "not_started" &&
          exercise.latestSubmissionStatus === "not_started");

      return matchesQuery && matchesFilter;
    });
  }, [exerciseSets, filter, query]);

  useEffect(() => {
    listExerciseSets()
      .then((result) => setExerciseSets(result.exerciseSets))
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "加载练习失败");
      })
      .finally(() => setLoadingExercises(false));
  }, []);

  return (
    <div className="workspace exercises-workspace">
      <header className="page-head">
        <div>
          <p className="page-eyebrow">教学活动</p>
          <h1>练习</h1>
          <p className="muted">创建练习、跟踪提交进度并处理待批改内容。</p>
        </div>
      </header>

      {error ? <p className="error-text">{error}</p> : null}

      <section className="workbench-main">
        <div className="list-toolbar">
          <label className="search-field">
            <Search aria-hidden="true" />
            <Input
              placeholder="搜索练习"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <div className="exercise-toolbar-actions">
            <div className="segmented-control" aria-label="练习状态筛选">
              <Button
                variant="ghost"
                size="sm"
                className={filter === "all" ? "active" : ""}
                onClick={() => setFilter("all")}
                type="button"
              >
                全部
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={filter === "not_started" ? "active" : ""}
                onClick={() => setFilter("not_started")}
                type="button"
              >
                未开始
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className={filter === "submitted" ? "active" : ""}
                onClick={() => setFilter("submitted")}
                type="button"
              >
                待处理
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
            <ButtonLink
              className="button"
              render={<Link href={APP_ROUTES.exercisesNew} />}
            >
              <Plus aria-hidden="true" className="button-icon" />
              创建练习
            </ButtonLink>
          </div>
        </div>
        <div className="table-wrap">
          <Table scroll={false} className="table responsive-table">
            <TableHeader>
              <TableRow>
                <TableHead>练习</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>开放时间</TableHead>
                <TableHead>得分</TableHead>
                <TableHead>提交情况</TableHead>
                <TableHead>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loadingExercises ? (
                <TableSkeletonRows colSpan={6} count={6} />
              ) : null}
              {filteredExerciseSets.map((exercise) => (
                <TableRow
                  className="exercise-row-link"
                  key={exercise.id}
                  onClick={(event) => {
                    if (
                      event.target instanceof Element &&
                      event.target.closest("a, button")
                    ) {
                      return;
                    }
                    router.push(exerciseDetail(exercise.id));
                  }}
                >
                  <TableCell data-label="练习">
                    <div className="exercise-title-cell">
                      <Link
                        className={
                          exercise.viaSuperAdmin ? "rainbow-text" : undefined
                        }
                        href={exerciseDetail(exercise.id)}
                        title={
                          exercise.viaSuperAdmin
                            ? "仅最高管理员可见"
                            : undefined
                        }
                      >
                        {exercise.title}
                      </Link>
                      <small>
                        <UserProfileLink
                          className="user-profile-link"
                          compactBadges
                          user={exercise.createdBy}
                        />{" "}
                        · {exercise.questionCount} 道题 · 更新于{" "}
                        {formatRelativeTime(exercise.updatedAt)}
                      </small>
                    </div>
                  </TableCell>
                  <TableCell data-label="状态">
                    {submissionStatusLabel(exercise.latestSubmissionStatus)}
                  </TableCell>
                  <TableCell data-label="开放时间">
                    <div className="schedule-cell">
                      <span>开始 {formatDateTime(exercise.openAt)}</span>
                      <span>截止 {formatDateTime(exercise.dueAt)}</span>
                    </div>
                  </TableCell>
                  <TableCell data-label="得分">
                    {exercise.latestScore === null || exercise.maxScore === null
                      ? "-"
                      : `${exercise.latestScore}/${exercise.maxScore}`}
                  </TableCell>
                  <TableCell data-label="提交情况">
                    {exercise.canManage ? (
                      <div className="submission-count-cell">
                        <span>{exercise.submissionCount} 份提交</span>
                        <small>{exercise.pendingReviewCount} 份待批改</small>
                      </div>
                    ) : exercise.latestSubmissionStatus === "not_started" ? (
                      "尚未提交"
                    ) : (
                      "已提交"
                    )}
                  </TableCell>
                  <TableCell data-label="操作">
                    <div className="table-actions compact">
                      {exercise.canManage ? (
                        <ButtonLink
                          variant="ghost"
                          size="sm"
                          className="table-action"
                          render={
                            <Link href={exerciseSubmissions(exercise.id)} />
                          }
                        >
                          <ClipboardCheck
                            aria-hidden="true"
                            className="button-icon"
                          />
                          批改
                        </ButtonLink>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {!loadingExercises && filteredExerciseSets.length === 0 ? (
                <TableRow className="exercise-empty-row">
                  <TableCell className="empty-cell" colSpan={6}>
                    <div className="empty-panel">
                      <strong>
                        {exerciseSets.length === 0
                          ? "暂无练习"
                          : "没有匹配的练习"}
                      </strong>
                      <span>
                        {exerciseSets.length === 0
                          ? "可以从练习集文件创建第一份练习。"
                          : "换一个关键词或状态筛选。"}
                      </span>
                      {exerciseSets.length === 0 ? (
                        <ButtonLink
                          variant="secondary"
                          className="button secondary"
                          render={<Link href={APP_ROUTES.exercisesNew} />}
                        >
                          <Plus aria-hidden="true" className="button-icon" />
                          创建练习
                        </ButtonLink>
                      ) : null}
                    </div>
                  </TableCell>
                </TableRow>
              ) : null}
            </TableBody>
          </Table>
        </div>
      </section>
    </div>
  );
}
