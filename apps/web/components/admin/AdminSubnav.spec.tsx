import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMe } from "@/lib/api";
import { AdminSubnav } from "./AdminSubnav";
import { AdminAccessProvider } from "./AdminAccessProvider";
import { AdminShell } from "./AdminShell";

const route = vi.hoisted(() => ({ pathname: "/app/admin/users" }));
vi.mock("next/navigation", () => ({
  usePathname: () => route.pathname,
}));
vi.mock("@/lib/api", () => ({
  getMe: vi.fn(),
}));

const baseUser = {
  id: "user-1",
  username: "admin",
  displayName: "Admin",
  status: "active" as const,
  aiCallCount: 0,
  aiCallLimit: null,
  bio: "",
  bannerUrl: null,
  avatarUrl: null,
  openContentInCurrentTab: false,
};

describe("AdminSubnav", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    route.pathname = "/app/admin/users";
  });

  it("blocks direct access to a super administrator page for administrators", async () => {
    route.pathname = "/app/admin/settings";
    vi.mocked(getMe).mockResolvedValue({
      user: { ...baseUser, systemRole: "admin" },
    });
    render(
      <AdminAccessProvider>
        <AdminShell>
          <div>系统配置表单</div>
        </AdminShell>
      </AdminAccessProvider>,
    );
    expect(
      await screen.findByText("你没有权限访问此管理功能"),
    ).toBeInTheDocument();
    expect(screen.queryByText("系统配置表单")).not.toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "返回管理总览" }),
    ).toBeInTheDocument();
    expect(getMe).toHaveBeenCalledTimes(1);
  });

  it("does not expose management tools to ordinary members", async () => {
    vi.mocked(getMe).mockResolvedValue({
      user: { ...baseUser, systemRole: "member" },
    });
    render(
      <AdminAccessProvider>
        <AdminShell>
          <div>成员配置表单</div>
        </AdminShell>
      </AdminAccessProvider>,
    );
    expect(
      await screen.findByText("你没有权限访问此管理功能"),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "成员管理" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("成员配置表单")).not.toBeInTheDocument();
  });

  it("groups management tools and marks the current page", async () => {
    vi.mocked(getMe).mockResolvedValue({
      user: { ...baseUser, systemRole: "super_admin" },
    });

    render(
      <AdminAccessProvider>
        <AdminSubnav />
      </AdminAccessProvider>,
    );

    expect(await screen.findByText("人员与权限")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText("内容与资源")).toBeInTheDocument(),
    );
    expect(screen.getByText("系统与服务")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "成员管理" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "管理总览" })).toBeInTheDocument();
    expect(screen.queryByText("权限组")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "文档权限" })).toBeInTheDocument();
  });

  it("shows badges and access tokens to administrators while hiding capacity and forum management", async () => {
    vi.mocked(getMe).mockResolvedValue({
      user: { ...baseUser, systemRole: "admin" },
    });

    render(
      <AdminAccessProvider>
        <AdminSubnav />
      </AdminAccessProvider>,
    );

    await waitFor(() => expect(getMe).toHaveBeenCalledTimes(1));
    // 管理员可见：徽章管理、访问令牌
    expect(
      await screen.findByRole("link", { name: "徽章管理" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "访问令牌" })).toBeInTheDocument();
    // 管理员不可见：容量管理、版块管理、系统设置等最高管理员专属项
    expect(
      screen.queryByRole("link", { name: "容量管理" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "版块管理" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "系统设置" }),
    ).not.toBeInTheDocument();
  });
});
