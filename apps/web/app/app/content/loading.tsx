import "./content.css";
import {
  TableBody,
  TableRow,
  TableCell,
  Table,
  TableHeader,
  TableHead,
} from "@/components/ui/table";

function TreeRows() {
  return (
    <div className="content-tree-skeleton" aria-hidden="true">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="content-tree-skeleton-row" key={index}>
          <span className="skeleton-block content-tree-skeleton-toggle" />
          <span className="skeleton-block content-tree-skeleton-icon" />
          <span className="skeleton-block content-tree-skeleton-label" />
        </div>
      ))}
    </div>
  );
}

function TableRows() {
  return (
    <TableBody>
      {Array.from({ length: 6 }, (_, index) => (
        <TableRow className="content-table-skeleton-row" key={index}>
          <TableCell>
            <span className="content-table-skeleton-name">
              <span className="skeleton-block content-table-skeleton-icon" />
              <span className="skeleton-block content-table-skeleton-title" />
            </span>
          </TableCell>
          <TableCell>
            <span className="skeleton-block content-table-skeleton-time" />
          </TableCell>
          <TableCell>
            <span className="skeleton-block content-table-skeleton-action" />
          </TableCell>
        </TableRow>
      ))}
    </TableBody>
  );
}

export default function ContentLoading() {
  return (
    <div
      aria-label="正在加载文档"
      className="workspace content-workspace"
      role="status"
    >
      <section className="content-drive-layout">
        <aside className="content-drive-sidebar" aria-hidden="true">
          <div className="content-loading-nav">
            <span className="skeleton-block" />
            <span className="skeleton-block" />
            <span className="skeleton-block" />
          </div>
          <div className="content-drive-sidebar-title">文件夹</div>
          <TreeRows />
        </aside>

        <div className="content-drive-main">
          <div className="content-drive-toolbar content-loading-toolbar">
            <div className="content-drive-location">
              <span className="content-loading-location">文档</span>
            </div>
            <span className="skeleton-block content-loading-search" />
            <div className="content-loading-actions" aria-hidden="true">
              <span className="skeleton-block" />
              <span className="skeleton-block" />
              <span className="skeleton-block wide" />
            </div>
          </div>

          <div className="content-drive-content">
            <div className="content-drive-list table-wrap">
              <Table
                scroll={false}
                className="table responsive-table content-items-table content-drive-table"
              >
                <TableHeader>
                  <TableRow>
                    <TableHead scope="col">文件名</TableHead>
                    <TableHead scope="col">最近更新</TableHead>
                    <TableHead scope="col">
                      <span className="sr-only">操作</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableRows />
              </Table>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
