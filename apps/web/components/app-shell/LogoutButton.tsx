"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { LogOut } from "lucide-react";
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { logout } from "@/lib/api";
import { Spinner } from "@/components/system/Loading";
import { Button } from "@/components/ui/button";

export function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  const [failed, setFailed] = useState(false);
  async function onLogout() {
    setLoading(true);

    try {
      const result = await logout();
      if (!result.ok) throw new Error();
      setFailed(false);
      router.replace("/");
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        aria-busy={loading}
        aria-label={loading ? "正在退出" : "退出登录"}
        className="nav-button rail-logout-button"
        disabled={loading}
        onClick={onLogout}
        type="button"
      >
        {loading ? (
          <Spinner size={17} className="rail-icon" />
        ) : (
          <LogOut aria-hidden="true" className="rail-icon" />
        )}
        <span className="rail-logout-label">退出登录</span>
      </Button>
      <Dialog open={failed} onOpenChange={setFailed}>
        <DialogContent className="logout-failed-dialog">
          <DialogTitle>尚未退出登录</DialogTitle>
          <DialogDescription>
            无法确认退出成功。请检查网络后重试，共用电脑上请勿直接离开。
          </DialogDescription>
          <DialogFooter>
            <Button disabled={loading} onClick={onLogout}>
              {loading ? "正在退出" : "重新退出"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
