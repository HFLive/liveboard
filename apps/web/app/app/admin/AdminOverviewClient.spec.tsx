import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getMe } from "@/lib/api";
import { AdminOverviewClient } from "./AdminOverviewClient";
import { AdminAccessProvider } from "@/components/admin/AdminAccessProvider";

vi.mock("@/lib/api", () => ({
  getMe: vi.fn(),
}));

vi.mock("@/lib/useDocumentTitle", () => ({
  useDocumentTitle: vi.fn(),
}));

const user = {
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

describe("AdminOverviewClient", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("organizes management entries into task groups", async () => {
    vi.mocked(getMe).mockResolvedValue({
      user: { ...user, systemRole: "super_admin" },
    });

    render(
      <AdminAccessProvider>
        <AdminOverviewClient />
      </AdminAccessProvider>,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "管理总览" }),
    ).toBeInTheDocument();
    expect(await screen.findByText("人员与权限")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByText("内容与资源")).toBeInTheDocument(),
    );
    expect(screen.getByRole("link", { name: /存储后端/ })).toBeInTheDocument();
  });

  it("exposes badges and access tokens to administrators but not capacity or forum management", async () => {
    vi.mocked(getMe).mockResolvedValue({
      user: { ...user, systemRole: "admin" },
    });

    render(
      <AdminAccessProvider>
        <AdminOverviewClient />
      </AdminAccessProvider>,
    );

    await waitFor(() => expect(getMe).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByRole("link", { name: /成员管理/ }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /徽章管理/ })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /访问令牌/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /容量管理/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /版块管理/ }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /系统设置/ }),
    ).not.toBeInTheDocument();
  });

  it("searches management tool names and descriptions", async () => {
    vi.mocked(getMe).mockResolvedValue({
      user: { ...user, systemRole: "super_admin" },
    });
    render(
      <AdminAccessProvider>
        <AdminOverviewClient />
      </AdminAccessProvider>,
    );
    await screen.findByRole("link", { name: /成员管理/ });
    fireEvent.change(screen.getByRole("textbox", { name: "搜索管理工具" }), {
      target: { value: "HTTPS" },
    });
    expect(screen.getByRole("link", { name: /系统设置/ })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /成员管理/ }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "清空搜索" }));
    expect(screen.getByRole("link", { name: /成员管理/ })).toBeInTheDocument();
  });
});
