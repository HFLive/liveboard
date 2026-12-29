import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api/client";
export function resourceError(kind: string, err: unknown) {
  if (err instanceof ApiError) {
    if (err.status === 403)
      return "没有访问此" + kind + "的权限，请联系教师或管理员。";
    if (err.status === 404) return kind + "不存在或链接已失效。";
  }
  return kind + "暂时无法加载，请检查网络后重试。";
}
export function ResourceUnavailable({
  message,
  retry,
}: {
  message: string;
  retry: () => void;
}) {
  return (
    <div className="empty-panel" role="alert">
      <strong>{message}</strong>
      <Button variant="secondary" type="button" onClick={retry}>
        重新加载
      </Button>
    </div>
  );
}
