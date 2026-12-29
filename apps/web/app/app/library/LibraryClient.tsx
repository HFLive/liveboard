"use client";

import { MouseEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Download,
  File,
  Image,
  LayoutGrid,
  MoreHorizontal,
  Pencil,
  Rows3,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  AssetInUseError,
  AssetReferenceSummary,
  assetDownloadUrl,
  deleteLibraryAsset,
  FileAssetSummary,
  listLibraryAssets,
  listAssetReferences,
  resolveBlockAssetUrl,
} from "@/lib/api";
import {
  assetTypeLabel,
  formatDateTime,
  formatRelativeTime,
} from "@/lib/labels";
import { APP_ROUTES, contentDetail, teachingPresent } from "@/lib/routes";
import { AssetRenameDialog } from "@/components/AssetRenameDialog";
import { SortIconSelect } from "@/components/SortIconSelect";
import { SkeletonRows } from "@/components/system/ProgressiveLoading";
import {
  FeedbackNotice,
  useFeedbackNotice,
} from "@/components/system/FeedbackNotice";
import { WorkbenchDialog } from "@/components/ui/workbench-dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DialogTitle } from "@/components/ui/dialog";

type AssetKindFilter = "all" | "image" | "file";
type AssetSort = "newest" | "oldest" | "name" | "references";
type AssetView = "grid" | "list";

const SORT_OPTIONS = [
  { value: "newest", label: "最新上传" },
  { value: "oldest", label: "最早上传" },
  { value: "name", label: "按名称" },
  { value: "references", label: "按引用数" },
] as const;

export function LibraryClient() {
  const [assets, setAssets] = useState<FileAssetSummary[]>([]);
  const [query, setQuery] = useState("");
  const [kindFilter, setKindFilter] = useState<AssetKindFilter>("all");
  const [sort, setSort] = useState<AssetSort>("newest");
  const [view, setView] = useState<AssetView>("grid");
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [showDetail, setShowDetail] = useState(false);
  const [renamingImage, setRenamingImage] = useState<FileAssetSummary | null>(
    null,
  );
  const [deleteTarget, setDeleteTarget] = useState<FileAssetSummary | null>(
    null,
  );
  const [blockedDelete, setBlockedDelete] = useState<{
    filename: string;
    message: string;
    references: AssetReferenceSummary[];
  } | null>(null);
  const [messageNotice, setMessage] = useFeedbackNotice();
  const [errorNotice, setError] = useFeedbackNotice();
  const [loadingAssets, setLoadingAssets] = useState(true);
  const [selectedAssetIds, setSelectedAssetIds] = useState<Set<string>>(
    new Set(),
  );
  const [referenceDetail, setReferenceDetail] = useState<{
    filename: string;
    references: AssetReferenceSummary[];
  } | null>(null);

  const filteredAssets = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return assets
      .filter((asset) => {
        const matchesQuery = normalizedQuery
          ? asset.filename.toLowerCase().includes(normalizedQuery) ||
            asset.mimeType.toLowerCase().includes(normalizedQuery) ||
            assetTypeLabel(asset.mimeType, asset.filename)
              .toLowerCase()
              .includes(normalizedQuery)
          : true;
        const isImage = asset.mimeType.startsWith("image/");
        const matchesKind =
          kindFilter === "all" ||
          (kindFilter === "image" && isImage) ||
          (kindFilter === "file" && !isImage);
        return matchesQuery && matchesKind;
      })
      .sort((left, right) => {
        if (sort === "name") {
          return left.filename.localeCompare(right.filename);
        }

        if (sort === "references") {
          return (right.referenceCount ?? 0) - (left.referenceCount ?? 0);
        }

        const leftTime = new Date(left.createdAt ?? 0).getTime();
        const rightTime = new Date(right.createdAt ?? 0).getTime();

        return sort === "oldest" ? leftTime - rightTime : rightTime - leftTime;
      });
  }, [assets, kindFilter, query, sort]);
  const selectedAsset = selectedAssetId
    ? (filteredAssets.find((asset) => asset.id === selectedAssetId) ?? null)
    : null;
  async function load() {
    const result = await listLibraryAssets();
    setAssets(result.assets);
    setSelectedAssetId((current) =>
      current && result.assets.some((asset) => asset.id === current)
        ? current
        : null,
    );
  }

  useEffect(() => {
    load()
      .catch((caught) => {
        setError(caught instanceof Error ? caught.message : "加载文档附件失败");
      })
      .finally(() => setLoadingAssets(false));
  }, []);

  useEffect(() => {
    if (!showDetail) return;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setSelectedAssetId(null);
      setShowDetail(false);
    }

    window.addEventListener("keydown", onKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [showDetail]);

  useEffect(() => {
    if (
      selectedAssetId &&
      !filteredAssets.some((asset) => asset.id === selectedAssetId)
    ) {
      setSelectedAssetId(null);
      setShowDetail(false);
    }
  }, [filteredAssets, selectedAssetId]);

  function selectAsset(assetId: string) {
    setSelectedAssetId(assetId);
    setShowDetail(true);
  }

  function clearSelection() {
    setSelectedAssetId(null);
    setShowDetail(false);
  }

  function clearSelectionFromBackground(event: MouseEvent<HTMLDivElement>) {
    const target = event.target;

    if (
      !(target instanceof HTMLElement) ||
      target.closest(
        ".asset-card, .asset-list-row, button, a, input, select, label",
      )
    ) {
      return;
    }

    clearSelection();
  }

  function toggleAssetSelection(assetId: string) {
    setSelectedAssetIds((current) => {
      const next = new Set(current);
      if (next.has(assetId)) next.delete(assetId);
      else next.add(assetId);
      return next;
    });
  }

  function downloadSelected() {
    const selected = assets.filter((asset) => selectedAssetIds.has(asset.id));
    selected.forEach((asset, index) => {
      window.setTimeout(() => {
        const anchor = document.createElement("a");
        anchor.href = assetDownloadUrl(asset.id);
        anchor.download = asset.filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      }, index * 120);
    });
    setMessage(`已开始下载 ${selected.length} 个文件`);
  }

  async function showReferences(asset: FileAssetSummary) {
    try {
      const result = await listAssetReferences(asset.id);
      setReferenceDetail({
        filename: asset.filename,
        references: result.references,
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "加载引用来源失败");
    }
  }

  async function onDelete(asset: FileAssetSummary) {
    setError(null);
    setMessage(null);
    setBlockedDelete(null);

    try {
      await deleteLibraryAsset(asset.id);
      setMessage("文件已删除");
      setDeleteTarget(null);
      await load();
    } catch (caught) {
      if (caught instanceof AssetInUseError) {
        setDeleteTarget(null);
        setBlockedDelete({
          filename: asset.filename,
          message: caught.message,
          references: caught.references,
        });
        return;
      }

      setError(caught instanceof Error ? caught.message : "删除失败");
    }
  }

  return (
    <div className="workspace library-workspace">
      <Link className="page-back-link" href={APP_ROUTES.content}>
        <ArrowLeft aria-hidden="true" />
        返回文档
      </Link>
      <header className="page-head">
        <div>
          <p className="page-eyebrow">资源管理</p>
          <h1>文件</h1>
          <p className="muted">
            查看文档正在引用的图片与附件。新文件只能在编辑文档时上传。
          </p>
        </div>
      </header>

      <FeedbackNotice notice={errorNotice} tone="error" />
      <FeedbackNotice notice={messageNotice} tone="success" />

      <section className="library-layout">
        <div className="workbench-main" onClick={clearSelectionFromBackground}>
          <div className="list-toolbar">
            <label className="search-field">
              <Search aria-hidden="true" />
              <Input
                aria-label="搜索文件"
                onChange={(event) => setQuery(event.target.value)}
                placeholder="搜索文件名或类型"
                value={query}
              />
            </label>
            <div className="toolbar-row">
              <NativeSelect
                aria-label="筛选文件类型"
                className="select compact-select"
                value={kindFilter}
                onChange={(event) =>
                  setKindFilter(event.target.value as AssetKindFilter)
                }
              >
                <option value="all">全部类型</option>
                <option value="image">图片</option>
                <option value="file">附件</option>
              </NativeSelect>
              <SortIconSelect
                onChange={setSort}
                options={SORT_OPTIONS}
                value={sort}
              />
              <div
                className="segmented-control library-view-toggle"
                aria-label="文件展示方式"
              >
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="网格视图"
                  aria-pressed={view === "grid"}
                  className={view === "grid" ? "active" : ""}
                  onClick={() => setView("grid")}
                  title="网格视图"
                  type="button"
                >
                  <LayoutGrid aria-hidden="true" strokeWidth={1.8} />
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label="列表视图"
                  aria-pressed={view === "list"}
                  className={view === "list" ? "active" : ""}
                  onClick={() => setView("list")}
                  title="列表视图"
                  type="button"
                >
                  <Rows3 aria-hidden="true" strokeWidth={1.8} />
                </Button>
              </div>
            </div>
          </div>

          {selectedAssetIds.size > 0 ? (
            <div className="library-batch-bar">
              <span>已选择 {selectedAssetIds.size} 个文件</span>
              <Button
                variant="secondary"
                className="button secondary"
                onClick={downloadSelected}
                type="button"
              >
                <Download aria-hidden="true" className="button-icon" />
                批量下载
              </Button>
              <Button
                variant="secondary"
                className="button secondary"
                onClick={() => setSelectedAssetIds(new Set())}
                type="button"
              >
                取消选择
              </Button>
            </div>
          ) : null}

          {view === "grid" ? (
            <div className="asset-grid">
              {loadingAssets ? <SkeletonRows count={6} /> : null}
              {filteredAssets.map((asset) => {
                const isImage = asset.mimeType.startsWith("image/");
                const Icon = isImage ? Image : File;

                return (
                  <article
                    className={
                      selectedAsset?.id === asset.id
                        ? "asset-card active"
                        : "asset-card"
                    }
                    key={asset.id}
                    onClick={() => selectAsset(asset.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        selectAsset(asset.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <label
                      className="asset-select-control"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <input
                        aria-label={`选择 ${asset.filename}`}
                        checked={selectedAssetIds.has(asset.id)}
                        onChange={() => toggleAssetSelection(asset.id)}
                        type="checkbox"
                      />
                    </label>
                    <div className="asset-preview">
                      {isImage ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt={asset.filename}
                          src={resolveBlockAssetUrl(asset.url)}
                        />
                      ) : (
                        <Icon aria-hidden="true" />
                      )}
                    </div>
                    <div className="asset-info">
                      <strong>{asset.filename}</strong>
                      <span title={asset.mimeType}>
                        {assetTypeLabel(asset.mimeType, asset.filename)}
                      </span>
                      <small>
                        {formatFileSize(asset.sizeBytes)} /{" "}
                        {formatRelativeTime(asset.createdAt)}
                      </small>
                    </div>
                    <div className="asset-actions">
                      <span>{asset.referenceCount ?? 0} 处引用</span>
                    </div>
                  </article>
                );
              })}

              {!loadingAssets && filteredAssets.length === 0 ? (
                <LibraryEmpty assetsCount={assets.length} />
              ) : null}
            </div>
          ) : (
            <div className="asset-list">
              {loadingAssets ? <SkeletonRows count={6} /> : null}
              {filteredAssets.map((asset) => {
                const isImage = asset.mimeType.startsWith("image/");
                const Icon = isImage ? Image : File;

                return (
                  <article
                    className={
                      selectedAsset?.id === asset.id
                        ? "asset-list-row active"
                        : "asset-list-row"
                    }
                    key={asset.id}
                    onClick={() => selectAsset(asset.id)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        selectAsset(asset.id);
                      }
                    }}
                    role="button"
                    tabIndex={0}
                  >
                    <Icon aria-hidden="true" />
                    <span>
                      <strong>{asset.filename}</strong>
                      <small title={asset.mimeType}>
                        {assetTypeLabel(asset.mimeType, asset.filename)}
                        {asset.createdAt
                          ? ` · ${formatRelativeTime(asset.createdAt)}`
                          : ""}
                      </small>
                    </span>
                    <em>{formatFileSize(asset.sizeBytes)}</em>
                    <button
                      className="asset-reference-button"
                      disabled={!asset.referenceCount}
                      onClick={(event) => {
                        event.stopPropagation();
                        void showReferences(asset);
                      }}
                      type="button"
                    >
                      {asset.referenceCount ?? 0} 处引用
                    </button>
                    <input
                      aria-label={`选择 ${asset.filename}`}
                      checked={selectedAssetIds.has(asset.id)}
                      onClick={(event) => event.stopPropagation()}
                      onChange={() => toggleAssetSelection(asset.id)}
                      type="checkbox"
                    />
                  </article>
                );
              })}
              {!loadingAssets && filteredAssets.length === 0 ? (
                <LibraryEmpty assetsCount={assets.length} />
              ) : null}
            </div>
          )}
        </div>

        {selectedAsset ? (
          <>
            <button
              aria-label="关闭文件详情"
              className={`asset-detail-backdrop ${showDetail ? "open" : ""}`}
              onClick={clearSelection}
              type="button"
            />

            <aside
              aria-labelledby="asset-detail-title"
              aria-modal="true"
              className={`asset-detail-panel ${showDetail ? "open" : ""}`}
              role="dialog"
            >
              <button
                aria-label="关闭文件详情"
                className="asset-detail-close"
                onClick={clearSelection}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </button>
              <div className="asset-detail-preview">
                {selectedAsset.mimeType.startsWith("image/") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    alt={selectedAsset.filename}
                    src={resolveBlockAssetUrl(selectedAsset.url)}
                  />
                ) : (
                  <File aria-hidden="true" />
                )}
              </div>
              <div className="asset-detail-body">
                <h2 id="asset-detail-title">{selectedAsset.filename}</h2>
                <dl>
                  <div>
                    <dt>类型</dt>
                    <dd title={selectedAsset.mimeType}>
                      {assetTypeLabel(
                        selectedAsset.mimeType,
                        selectedAsset.filename,
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt>大小</dt>
                    <dd>{formatFileSize(selectedAsset.sizeBytes)}</dd>
                  </div>
                  <div>
                    <dt>上传时间</dt>
                    <dd>{formatDateTime(selectedAsset.createdAt)}</dd>
                  </div>
                  <div>
                    <dt>引用</dt>
                    <dd>{selectedAsset.referenceCount ?? 0} 处</dd>
                  </div>
                </dl>
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger
                    render={
                      <Button
                        variant="secondary"
                        className="button secondary"
                      />
                    }
                  >
                    <MoreHorizontal
                      aria-hidden="true"
                      className="button-icon"
                    />
                    文件操作
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" side="top">
                    <DropdownMenuItem
                      render={<a href={assetDownloadUrl(selectedAsset.id)} />}
                    >
                      <Download aria-hidden="true" /> 下载
                    </DropdownMenuItem>
                    {selectedAsset.mimeType.startsWith("image/") ? (
                      <DropdownMenuItem
                        onClick={() => {
                          setError(null);
                          setMessage(null);
                          setRenamingImage(selectedAsset);
                        }}
                      >
                        <Pencil aria-hidden="true" /> 重命名图片
                      </DropdownMenuItem>
                    ) : null}
                    <DropdownMenuItem
                      onClick={() => void showReferences(selectedAsset)}
                    >
                      查看引用来源
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => setDeleteTarget(selectedAsset)}
                    >
                      <Trash2 aria-hidden="true" /> 删除
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </aside>
          </>
        ) : null}
      </section>

      {renamingImage ? (
        <AssetRenameDialog
          asset={renamingImage}
          label="图片"
          onClose={() => setRenamingImage(null)}
          onError={setError}
          onRenamed={({ id, filename }) => {
            setAssets((current) =>
              current.map((asset) =>
                asset.id === id ? { ...asset, filename } : asset,
              ),
            );
            setMessage("图片已重命名");
          }}
        />
      ) : null}

      {deleteTarget ? (
        <WorkbenchDialog onClose={() => setDeleteTarget(null)}>
          <div className="modal-panel">
            <div className="modal-head">
              <DialogTitle>删除文件</DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                className="icon-button subtle"
                onClick={() => setDeleteTarget(null)}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="modal-body">
              <p className="muted">
                确定删除“{deleteTarget.filename}
                ”吗？如果它正在被文档或课件引用，系统会拒绝删除并显示引用位置。
              </p>
            </div>
            <div className="modal-foot">
              <div className="button-row">
                <Button
                  variant="secondary"
                  className="button secondary"
                  onClick={() => setDeleteTarget(null)}
                  type="button"
                >
                  取消
                </Button>
                <Button
                  variant="destructive"
                  className="button danger"
                  onClick={() => void onDelete(deleteTarget)}
                  type="button"
                >
                  删除
                </Button>
              </div>
            </div>
          </div>
        </WorkbenchDialog>
      ) : null}

      {blockedDelete ? (
        <WorkbenchDialog onClose={() => setBlockedDelete(null)}>
          <div
            aria-labelledby="asset-delete-blocked-title"
            className="modal-panel asset-reference-modal"
          >
            <div className="modal-head">
              <DialogTitle id="asset-delete-blocked-title">
                文件无法删除
              </DialogTitle>
              <Button
                variant="ghost"
                size="icon"
                className="icon-button subtle"
                onClick={() => setBlockedDelete(null)}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="modal-body">
              <div className="asset-reference-summary">
                <strong>{blockedDelete.message}</strong>
                <p>
                  “{blockedDelete.filename}
                  ”正在被以下内容使用。请先从对应文档或课件中移除，再删除这个文件。
                </p>
              </div>
              <div className="asset-reference-list">
                {blockedDelete.references.map((reference) => {
                  if (reference.targetType === "teaching_deck") {
                    return (
                      <a
                        href={teachingPresent(reference.deckId)}
                        key={`deck-${reference.deckId}-${reference.itemId}`}
                      >
                        <span>课件</span>
                        <strong>{reference.deckTitle}</strong>
                      </a>
                    );
                  }

                  return (
                    <a
                      href={contentDetail(reference.fileId)}
                      key={`file-${reference.fileId}-${reference.blockId}`}
                    >
                      <span>文档</span>
                      <strong>{reference.fileTitle}</strong>
                    </a>
                  );
                })}
              </div>
            </div>
            <div className="modal-foot">
              <Button
                variant="secondary"
                className="button secondary"
                onClick={() => setBlockedDelete(null)}
                type="button"
              >
                关闭
              </Button>
            </div>
          </div>
        </WorkbenchDialog>
      ) : null}

      {referenceDetail ? (
        <WorkbenchDialog onClose={() => setReferenceDetail(null)}>
          <div
            aria-labelledby="asset-reference-title"
            className="modal-panel asset-reference-modal"
          >
            <div className="modal-head">
              <div>
                <DialogTitle id="asset-reference-title">引用来源</DialogTitle>
                <p className="muted">{referenceDetail.filename}</p>
              </div>
              <Button
                variant="ghost"
                size="icon"
                className="icon-button subtle"
                onClick={() => setReferenceDetail(null)}
                title="关闭"
                type="button"
              >
                <X aria-hidden="true" />
              </Button>
            </div>
            <div className="modal-body">
              {referenceDetail.references.length > 0 ? (
                <div className="asset-reference-list">
                  {referenceDetail.references.map((reference) =>
                    reference.targetType === "teaching_deck" ? (
                      <a
                        href={teachingPresent(reference.deckId)}
                        key={`deck-${reference.deckId}-${reference.itemId}`}
                      >
                        <span>课件</span>
                        <strong>{reference.deckTitle}</strong>
                      </a>
                    ) : (
                      <a
                        href={contentDetail(reference.fileId)}
                        key={`file-${reference.fileId}-${reference.blockId}`}
                      >
                        <span>文档</span>
                        <strong>{reference.fileTitle}</strong>
                      </a>
                    ),
                  )}
                </div>
              ) : (
                <div className="empty-panel">
                  <strong>当前没有引用</strong>
                  <span>这个文件可以安全删除或替换。</span>
                </div>
              )}
            </div>
          </div>
        </WorkbenchDialog>
      ) : null}
    </div>
  );
}

function LibraryEmpty({ assetsCount }: { assetsCount: number }) {
  return (
    <div className="empty-panel asset-empty">
      <strong>{assetsCount === 0 ? "暂无文档附件" : "没有匹配的文件"}</strong>
      <span>
        {assetsCount === 0
          ? "上传过的图片和附件会自动收录在这里。"
          : "换一个关键词或筛选条件试试。"}
      </span>
    </div>
  );
}

function formatFileSize(size: number) {
  if (size < 1024) {
    return `${size} B`;
  }

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }

  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}
