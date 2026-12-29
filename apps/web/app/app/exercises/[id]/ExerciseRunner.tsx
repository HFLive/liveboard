"use client";

import { FormEvent, useEffect, useState, useRef } from "react";
import Link from "next/link";
import { ArrowLeft, X } from "lucide-react";
import {
  ExerciseQuestion,
  ExerciseSetDetail,
  getExerciseSet,
  listMySubmissions,
  SubmissionSummary,
  submitExerciseSet,
  newAttemptId,
} from "@/lib/api";
import {
  formatDateTime,
  questionTypeLabel,
  submissionStatusLabel,
} from "@/lib/labels";
import { APP_ROUTES, classroomDetail } from "@/lib/routes";
import { AutoTextarea } from "@/components/AutoTextarea";
import { useLocalDraft } from "@/lib/use-local-draft";
import {
  ResourceUnavailable,
  resourceError,
} from "@/components/system/ResourceUnavailable";
import { SkeletonRows } from "@/components/system/ProgressiveLoading";
import { Spinner } from "@/components/system/Loading";
import { WorkbenchDialog } from "@/components/ui/workbench-dialog";
import { Button } from "@/components/ui/button";
import { DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";

type AnswerState = Record<string, string | string[] | boolean>;

function getPromptText(question: ExerciseQuestion): string {
  if (
    question.promptJson &&
    typeof question.promptJson === "object" &&
    "text" in question.promptJson &&
    typeof question.promptJson.text === "string"
  ) {
    return question.promptJson.text;
  }

  return "未命名题目";
}

function getOptions(question: ExerciseQuestion): string[] {
  if (
    question.optionsJson &&
    typeof question.optionsJson === "object" &&
    "options" in question.optionsJson &&
    Array.isArray(question.optionsJson.options)
  ) {
    return question.optionsJson.options.filter(
      (item): item is string => typeof item === "string",
    );
  }

  return [];
}

function normalizeAnswer(
  question: ExerciseQuestion,
  value: AnswerState[string] | undefined,
) {
  if (value === undefined) {
    return null;
  }

  if (question.type === "true_false") {
    return value === true || value === "true";
  }

  if (question.type === "multiple_choice") {
    return Array.isArray(value) ? value : [];
  }

  return typeof value === "string" ? value : "";
}

function getAnswerValue(
  question: ExerciseQuestion,
  answers: AnswerState,
): string | string[] | boolean | undefined {
  const value = answers[question.id];

  if (value !== undefined) {
    return value;
  }

  if (question.type === "multiple_choice") {
    return [];
  }

  if (question.type === "true_false") {
    return undefined;
  }

  return "";
}

export function ExerciseRunner({ exerciseSetId }: { exerciseSetId: string }) {
  const [exerciseSet, setExerciseSet] = useState<ExerciseSetDetail | null>(
    null,
  );
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [answers, setAnswers] = useState<AnswerState>({});
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [history, setHistory] = useState<"loading" | "ready" | "failed">(
    "loading",
  );
  const [submittedAnswers, setSubmittedAnswers] = useState<AnswerState | null>(
    null,
  );
  const [receipt, setReceipt] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [attemptId, setAttemptId] = useState<string | null>(null);
  const sending = useRef(false);
  const [showSubmitConfirmation, setShowSubmitConfirmation] = useState(false);
  const now = Date.now();
  const hasNotStarted =
    !!exerciseSet?.openAt && new Date(exerciseSet.openAt).getTime() > now;
  const hasEnded =
    !!exerciseSet?.dueAt && new Date(exerciseSet.dueAt).getTime() < now;
  const latestSubmission = submissions[0] ?? null;
  const reviewing =
    !!latestSubmission &&
    (!exerciseSet?.allowMultipleSubmissions ||
      hasEnded ||
      (!retrying && !Object.keys(answers).length));
  const canSubmit =
    !!exerciseSet?.canSubmit &&
    !hasNotStarted &&
    !hasEnded &&
    !reviewing &&
    history === "ready" &&
    (!receipt || retrying);
  const shownAnswers: AnswerState =
    submittedAnswers ??
    (reviewing && latestSubmission
      ? Object.fromEntries(
          latestSubmission.answers.map((a) => [
            a.questionId,
            typeof a.answerJson === "boolean" ||
            typeof a.answerJson === "string" ||
            Array.isArray(a.answerJson)
              ? a.answerJson
              : "",
          ]),
        )
      : answers);
  const answeredCount =
    exerciseSet?.questions.filter((question) =>
      isAnswered(question, shownAnswers[question.id]),
    ).length ?? 0;
  const unansweredCount = (exerciseSet?.questions.length ?? 0) - answeredCount;
  const unansweredRequired =
    exerciseSet?.questions.filter(
      (question) =>
        question.required !== false &&
        !isAnswered(question, answers[question.id]),
    ) ?? [];
  const progress = exerciseSet?.questions.length
    ? Math.round((answeredCount / exerciseSet.questions.length) * 100)
    : 0;
  const draft = useLocalDraft(
    "answer:" + exerciseSetId,
    Object.keys(answers).length ? { answers, attemptId } : null,
    (saved) => {
      if (saved.answers && typeof saved.answers === "object") {
        setAnswers(saved.answers);
        setAttemptId(saved.attemptId);
      }
    },
  );
  useEffect(() => {
    let active = true;
    if (!exerciseSet) {
      getExerciseSet(exerciseSetId)
        .then((r) => {
          if (active) setExerciseSet(r.exerciseSet);
        })
        .catch((err) => {
          if (active) setLoadError(resourceError("练习", err));
        });
    }
    return () => {
      active = false;
    };
  }, [exerciseSetId, reload, exerciseSet]);
  useEffect(() => {
    let active = true;
    setHistory("loading");
    listMySubmissions(exerciseSetId)
      .then(({ submissions: rows }) => {
        if (!active) return;
        if (receipt && !rows.some((s) => s.id === receipt)) {
          setHistory("failed");
          return;
        }
        setSubmittedAnswers(null);
        setSubmissions(rows);
        setHistory("ready");
      })
      .catch(() => {
        if (active) setHistory("failed");
      });
    return () => {
      active = false;
    };
  }, [exerciseSetId, reload, receipt]);

  function setAnswer(questionId: string, value: string | string[] | boolean) {
    setAttemptId(null);
    setAnswers((current) => ({
      ...current,
      [questionId]: value,
    }));
  }

  function toggleMultiple(questionId: string, option: string) {
    const current = answers[questionId];
    const values = Array.isArray(current) ? current : [];
    const next = values.includes(option)
      ? values.filter((item) => item !== option)
      : [...values, option];

    setAnswer(questionId, next);
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!exerciseSet || !canSubmit || loading) {
      return;
    }

    if (unansweredRequired.length > 0) {
      setError(`还有 ${unansweredRequired.length} 道必答题未完成`);
      document
        .getElementById(`question-${unansweredRequired[0]?.id}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    setError(null);
    setShowSubmitConfirmation(true);
  }

  async function confirmSubmit() {
    if (!exerciseSet || !canSubmit || loading) {
      return;
    }

    if (sending.current) return;
    sending.current = true;
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const payload = exerciseSet.questions.map((question) => ({
        questionId: question.id,
        answerJson: normalizeAnswer(
          question,
          getAnswerValue(question, answers),
        ),
      }));
      const id = attemptId ?? newAttemptId();
      setAttemptId(id);
      const { submission } = await submitExerciseSet(
        exerciseSet.id,
        payload,
        id,
      );
      setShowSubmitConfirmation(false);
      setHistory("loading");
      setSubmittedAnswers(answers);
      setReceipt(submission.id);
      setRetrying(false);
      setAnswers({});
      setAttemptId(null);
      draft.clear();
      setMessage(
        submission.score === null
          ? `已提交，状态：${submissionStatusLabel(submission.status)}`
          : `已提交，得分：${submission.score}/${submission.maxScore}`,
      );
    } catch (caught) {
      setError(
        caught instanceof Error && /[\u4e00-\u9fff]/.test(caught.message)
          ? caught.message
          : "未能确认提交结果，请检查网络后重试",
      );
    } finally {
      sending.current = false;
      setLoading(false);
    }
  }

  function refresh() {
    setLoadError("");
    setHistory("loading");
    setReload((v) => v + 1);
  }
  if (!exerciseSet)
    return (
      <div className="workspace exercise-runner">
        <Link className="page-back-link" href={APP_ROUTES.classrooms}>
          <ArrowLeft />
          返回课堂
        </Link>
        {loadError ? (
          <ResourceUnavailable message={loadError} retry={refresh} />
        ) : (
          <div className="workbench">
            <SkeletonRows />
            <SkeletonRows count={3} />
          </div>
        )}
      </div>
    );
  return (
    <div className="workspace exercise-runner">
      <Link
        className="page-back-link"
        href={classroomDetail(exerciseSet?.classroomId ?? "", "exercises")}
      >
        <ArrowLeft aria-hidden="true" />
        返回练习列表
      </Link>
      {history === "failed" && (
        <div className="empty-panel" role="alert">
          <strong>
            {receipt
              ? "答卷已提交，成绩暂时无法加载，无需再次交卷。"
              : "暂时无法读取提交记录。"}
          </strong>
          <Button type="button" variant="secondary" onClick={refresh}>
            重新获取结果
          </Button>
        </div>
      )}
      {reviewing && history === "ready" && (
        <div className="runner-review-bar">
          <strong>最近一次作答</strong>
          {exerciseSet.allowMultipleSubmissions &&
            !hasEnded &&
            exerciseSet.canSubmit && (
              <Button
                type="button"
                onClick={() => {
                  setRetrying(true);
                  setAnswers({});
                  setMessage(null);
                }}
              >
                再答一次
              </Button>
            )}
        </div>
      )}

      {error ? <p className="error-text">{error}</p> : null}
      {message ? <p className="success-text">{message}</p> : null}

      <form className="workbench exercise-runner-form" onSubmit={onSubmit}>
        <div className="workbench-main">
          <div className="panel-head">
            <div>
              <h2>{exerciseSet?.title ?? "练习"}</h2>
            </div>
            <span className="runner-head-meta">
              {history === "ready" || submittedAnswers
                ? `题目 · 已答 ${answeredCount}/${exerciseSet.questions.length}`
                : null}
            </span>
          </div>
          <div className="runner-question-list">
            {exerciseSet?.questions.map((question, index) => (
              <article
                className={`runner-question${
                  isAnswered(question, shownAnswers[question.id])
                    ? " answered"
                    : ""
                }`}
                id={`question-${question.id}`}
                key={question.id}
              >
                <div className="runner-question-head">
                  <span aria-hidden="true" className="runner-question-index">
                    {index + 1}
                  </span>
                  <div className="runner-question-title">
                    <h3>{getPromptText(question)}</h3>
                    <p>
                      {questionTypeLabel(question.type)} · {question.score} 分
                      {question.required === false ? " · 选答" : " · 必答"}
                    </p>
                  </div>
                </div>
                <QuestionInput
                  answer={shownAnswers[question.id]}
                  onChange={(value) => setAnswer(question.id, value)}
                  onToggle={(option) => toggleMultiple(question.id, option)}
                  question={question}
                  disabled={!canSubmit || loading}
                />
                {reviewing && history === "ready" && (
                  <AnswerFeedback
                    answer={latestSubmission?.answers.find(
                      (a) => a.questionId === question.id,
                    )}
                  />
                )}
              </article>
            ))}
          </div>
          {canSubmit && (
            <div className="mobile-submit-bar">
              <span>
                已答 {answeredCount}/{exerciseSet.questions.length}
              </span>
              <Button className="button" disabled={loading} type="submit">
                {loading ? "提交中" : "提交练习"}
              </Button>
            </div>
          )}
        </div>

        <aside className="workbench-side">
          <section className="action-panel runner-submit-panel">
            <h2>练习信息</h2>
            <dl className="runner-meta-list">
              <div>
                <dt>题数</dt>
                <dd>{exerciseSet?.questions.length ?? 0} 道</dd>
              </div>
              <div>
                <dt>开始</dt>
                <dd>
                  {exerciseSet?.openAt
                    ? formatDateTime(exerciseSet.openAt)
                    : "立即开始"}
                </dd>
              </div>
              <div>
                <dt>截止</dt>
                <dd>
                  {exerciseSet?.dueAt
                    ? formatDateTime(exerciseSet.dueAt)
                    : "不设截止时间"}
                </dd>
              </div>
              <div>
                <dt>提交</dt>
                <dd>
                  {exerciseSet?.allowMultipleSubmissions
                    ? "不限次数"
                    : "仅一次"}
                </dd>
              </div>
            </dl>
            {history === "ready" || submittedAnswers ? (
              <>
                <div
                  role="progressbar"
                  aria-valuenow={progress}
                  className="exercise-progress"
                  aria-label={`已完成 ${progress}%`}
                >
                  <span style={{ width: `${progress}%` }} />
                </div>
                <p className="exercise-progress-label">
                  已答 {answeredCount} 题 · 剩余 {unansweredCount} 题
                </p>
                <nav className="question-jump-list" aria-label="题目导航">
                  {exerciseSet?.questions.map((question, index) => (
                    <a
                      className={
                        isAnswered(question, shownAnswers[question.id])
                          ? "answered"
                          : ""
                      }
                      href={`#question-${question.id}`}
                      key={question.id}
                    >
                      {index + 1}
                    </a>
                  ))}
                </nav>
              </>
            ) : null}
            {hasNotStarted ? (
              <p className="notice-box">练习还未开始。</p>
            ) : null}
            {hasEnded ? <p className="notice-box">练习已截止。</p> : null}
            {reviewing && !exerciseSet.allowMultipleSubmissions ? (
              <p className="notice-box">这个练习仅允许提交一次。</p>
            ) : null}
            {canSubmit && (
              <Button
                className="button runner-submit-button"
                disabled={loading || !canSubmit}
                type="submit"
              >
                {loading ? "提交中" : "提交"}
              </Button>
            )}
          </section>

          {history === "loading" ? (
            <SkeletonRows count={2} />
          ) : (
            history === "ready" &&
            exerciseSet.canSubmit && (
              <section className="action-panel runner-history-panel">
                <h2>最近一次结果</h2>
                {latestSubmission ? (
                  <div className="runner-latest-result">
                    <strong>
                      {latestSubmission.score === null
                        ? submissionStatusLabel(latestSubmission.status)
                        : `${latestSubmission.score}/${latestSubmission.maxScore}`}
                    </strong>
                    {latestSubmission.score !== null && (
                      <span>
                        {submissionStatusLabel(latestSubmission.status)}
                      </span>
                    )}
                    {latestSubmission.feedback ? (
                      <p>{latestSubmission.feedback}</p>
                    ) : null}
                  </div>
                ) : (
                  <p className="muted">还没有提交记录。</p>
                )}
                {submissions.length > 1 ? (
                  <>
                    <h3 className="runner-history-title">历史提交</h3>
                    <div className="runner-submission-list">
                      {submissions.slice(1).map((submission, index) => (
                        <details
                          className="runner-submission"
                          key={submission.id}
                        >
                          <summary>
                            <span>
                              第 {submissions.length - index - 1} 次提交
                            </span>
                            <b>
                              {submission.score === null
                                ? submissionStatusLabel(submission.status)
                                : `${submission.score}/${submission.maxScore}`}
                            </b>
                          </summary>
                          <div className="runner-answer-list">
                            {submission.answers.map((answer, answerIndex) => (
                              <div className="runner-answer" key={answer.id}>
                                <strong>
                                  {answerIndex + 1}.{" "}
                                  {getQuestionText(answer.question?.promptJson)}
                                </strong>
                                <p>作答：{formatAnswer(answer.answerJson)}</p>
                                <AnswerFeedback answer={answer} />
                              </div>
                            ))}
                          </div>
                        </details>
                      ))}
                    </div>
                  </>
                ) : null}
              </section>
            )
          )}
        </aside>
      </form>
      {showSubmitConfirmation && exerciseSet ? (
        <WorkbenchDialog
          onClose={() => setShowSubmitConfirmation(false)}
          busy={loading}
        >
          <div
            aria-labelledby="exercise-submit-title"
            className="modal-panel exercise-submit-modal"
          >
            <div className="modal-head">
              <DialogTitle id="exercise-submit-title">确认提交练习</DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                className="icon-button subtle"
                disabled={loading}
                onClick={() => setShowSubmitConfirmation(false)}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="modal-body">
              <p>确定提交本次作答吗？提交后会正式记录这次结果。</p>
              {unansweredCount > 0 ? (
                <p className="muted">
                  仍有 {unansweredCount} 道选答题未作答，确认后将留空提交。
                </p>
              ) : null}
            </div>
            <div className="modal-foot">
              <div className="button-row">
                <Button
                  variant="secondary"
                  className="button secondary"
                  disabled={loading}
                  onClick={() => setShowSubmitConfirmation(false)}
                  type="button"
                >
                  取消
                </Button>
                <Button
                  className="button"
                  disabled={loading}
                  onClick={() => void confirmSubmit()}
                  type="button"
                >
                  {loading ? (
                    <Spinner size={16} className="button-icon" />
                  ) : null}
                  {loading ? "提交中" : "确认提交"}
                </Button>
              </div>
            </div>
          </div>
        </WorkbenchDialog>
      ) : null}
    </div>
  );
}

function AnswerFeedback({
  answer,
}: {
  answer: SubmissionSummary["answers"][number] | undefined;
}) {
  if (!answer) return null;
  return (
    <div className="runner-answer">
      <small>
        得分{" "}
        {answer.score === null
          ? "待批改"
          : answer.score + "/" + answer.question?.score}
      </small>
      {answer.question?.answerJson != null && (
        <p className="correct-answer">
          参考答案：{formatAnswer(answer.question.answerJson)}
        </p>
      )}
      {answer.feedback && <p>教师反馈：{answer.feedback}</p>}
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

function isAnswered(
  question: ExerciseQuestion,
  answer: string | string[] | boolean | undefined,
) {
  if (answer === undefined) {
    return false;
  }

  if (question.type === "multiple_choice") {
    return Array.isArray(answer) && answer.length > 0;
  }

  if (typeof answer === "string") {
    return Boolean(answer.trim());
  }

  return typeof answer === "boolean";
}

function QuestionInput({
  answer,
  onChange,
  onToggle,
  question,
  disabled,
}: {
  answer: string | string[] | boolean | undefined;
  onChange: (value: string | string[] | boolean) => void;
  onToggle: (option: string) => void;
  question: ExerciseQuestion;
  disabled: boolean;
}) {
  const options = getOptions(question);

  if (question.type === "single_choice") {
    return (
      <div className="choice-list">
        {options.map((option) => (
          <label
            className={answer === option ? "choice-row selected" : "choice-row"}
            key={option}
          >
            <input
              checked={answer === option}
              disabled={disabled}
              name={question.id}
              onChange={() => onChange(option)}
              type="radio"
            />
            {option}
          </label>
        ))}
      </div>
    );
  }

  if (question.type === "multiple_choice") {
    const values = Array.isArray(answer) ? answer : [];

    return (
      <div className="choice-list">
        {options.map((option) => (
          <label
            className={
              values.includes(option) ? "choice-row selected" : "choice-row"
            }
            key={option}
          >
            <input
              checked={values.includes(option)}
              disabled={disabled}
              onChange={() => onToggle(option)}
              type="checkbox"
            />
            {option}
          </label>
        ))}
      </div>
    );
  }

  if (question.type === "true_false") {
    return (
      <div className="choice-list">
        <label
          className={answer === true ? "choice-row selected" : "choice-row"}
        >
          <input
            checked={answer === true}
            disabled={disabled}
            name={question.id}
            onChange={() => onChange(true)}
            type="radio"
          />
          正确
        </label>
        <label
          className={answer === false ? "choice-row selected" : "choice-row"}
        >
          <input
            checked={answer === false}
            disabled={disabled}
            name={question.id}
            onChange={() => onChange(false)}
            type="radio"
          />
          错误
        </label>
      </div>
    );
  }

  if (question.type === "short_answer") {
    return (
      <AutoTextarea
        aria-label={getPromptText(question)}
        className="textarea"
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        rows={6}
        value={typeof answer === "string" ? answer : ""}
      />
    );
  }

  return (
    <Input
      aria-label={getPromptText(question)}
      className="input"
      disabled={disabled}
      onChange={(event) => onChange(event.target.value)}
      value={typeof answer === "string" ? answer : ""}
    />
  );
}
