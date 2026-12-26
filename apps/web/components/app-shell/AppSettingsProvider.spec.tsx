import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { apiResourceUrl, getPublicSettings } from "@/lib/api";
import { setAppTimeZone } from "@/lib/labels";
import {
  AppSettingsProvider,
  resetAppIconSettingsForTest,
  setAppFavicon,
  setAppIconSettings,
} from "./AppSettingsProvider";

vi.mock("@/lib/api", () => ({
  apiResourceUrl: vi.fn((path: string) => `http://api.test${path}`),
  getPublicSettings: vi.fn(),
}));
vi.mock("@/lib/labels", () => ({ setAppTimeZone: vi.fn() }));

const settingsResult = {
  settings: {
    workspaceName: "LiveBoard",
    workspaceSlug: "liveboard",
    timeZone: "Asia/Shanghai",
    faviconUrl: null,
    faviconLightUrl: null,
    faviconDarkUrl: null,
    updatedAt: "2026-07-14T00:00:00.000Z",
  },
};

describe("AppSettingsProvider", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAppIconSettingsForTest();
    document.head
      .querySelectorAll("link[rel~='icon']")
      .forEach((link) => link.remove());
  });

  it("keeps the built-in theme icons and animated mark when no icons are uploaded", async () => {
    vi.mocked(getPublicSettings).mockResolvedValue(settingsResult);

    render(
      <AppSettingsProvider>
        <span>工作区内容</span>
      </AppSettingsProvider>,
    );

    expect(screen.getByText("工作区内容")).toBeInTheDocument();
    await waitFor(() =>
      expect(setAppTimeZone).toHaveBeenCalledWith("Asia/Shanghai"),
    );
    expect(document.documentElement).toHaveAttribute(
      "data-site-brand-icons-ready",
    );
    const links = document.head.querySelectorAll("link[rel~='icon']");
    expect(links).toHaveLength(2);
    expect(links[0]).toHaveAttribute("href", "/favicon.ico?v=liveboard-c3");
    expect(links[0]).toHaveAttribute("media", "(prefers-color-scheme: light)");
    expect(links[1]).toHaveAttribute("media", "(prefers-color-scheme: dark)");
    expect(links[1]).toHaveAttribute(
      "href",
      "/favicon-dark.png?v=liveboard-c3",
    );
    expect(document.documentElement).not.toHaveAttribute(
      "data-site-brand-icon-light",
    );
    expect(document.documentElement).not.toHaveAttribute(
      "data-site-brand-icon-dark",
    );
  });

  it("keeps the cached timezone when public settings fail", async () => {
    vi.mocked(getPublicSettings).mockRejectedValue(new Error("offline"));

    render(<AppSettingsProvider>内容</AppSettingsProvider>);

    await waitFor(() => expect(getPublicSettings).toHaveBeenCalledTimes(1));
    expect(setAppTimeZone).not.toHaveBeenCalled();
    expect(document.documentElement).not.toHaveAttribute(
      "data-site-brand-icons-ready",
    );
  });

  it("keeps brand marks pending until icon settings are known", async () => {
    let resolveSettings:
      | ((value: Awaited<ReturnType<typeof getPublicSettings>>) => void)
      | undefined;
    vi.mocked(getPublicSettings).mockReturnValue(
      new Promise((resolve) => {
        resolveSettings = resolve;
      }),
    );

    render(<AppSettingsProvider>内容</AppSettingsProvider>);

    expect(document.documentElement).not.toHaveAttribute(
      "data-site-brand-icons-ready",
    );
    expect(document.head.querySelector("link[rel~='icon']")).toHaveAttribute(
      "href",
      "/favicon.ico?v=liveboard-c3",
    );

    resolveSettings?.(settingsResult);
    await waitFor(() =>
      expect(document.documentElement).toHaveAttribute(
        "data-site-brand-icons-ready",
      ),
    );
  });

  it("restores a validated uploaded icon from local cache before revalidation", () => {
    vi.mocked(getPublicSettings).mockReturnValue(
      new Promise<typeof settingsResult>(() => undefined),
    );
    window.localStorage.setItem(
      "liveboard:site-icon-settings:v1",
      JSON.stringify({
        faviconUrl: "/settings/favicon?v=7",
        faviconLightUrl: null,
        faviconDarkUrl: null,
      }),
    );

    render(<AppSettingsProvider>内容</AppSettingsProvider>);

    expect(document.documentElement).toHaveAttribute(
      "data-site-brand-icons-ready",
    );
    expect(document.documentElement).toHaveAttribute(
      "data-site-brand-icon-light",
      "true",
    );
    expect(
      document.documentElement.style.getPropertyValue(
        "--site-brand-icon-light",
      ),
    ).toContain("http://api.test/settings/favicon?v=7");
  });

  it("ignores invalid icon paths stored by the browser", () => {
    vi.mocked(getPublicSettings).mockReturnValue(
      new Promise<typeof settingsResult>(() => undefined),
    );
    window.localStorage.setItem(
      "liveboard:site-icon-settings:v1",
      JSON.stringify({
        faviconUrl: "https://tracker.example/icon.png",
        faviconLightUrl: null,
        faviconDarkUrl: null,
      }),
    );

    render(<AppSettingsProvider>内容</AppSettingsProvider>);

    expect(document.documentElement).not.toHaveAttribute(
      "data-site-brand-icons-ready",
    );
    expect(
      window.localStorage.getItem("liveboard:site-icon-settings:v1"),
    ).toBeNull();
  });

  it("installs the uploaded workspace favicon", async () => {
    vi.mocked(getPublicSettings).mockResolvedValue({
      settings: {
        ...settingsResult.settings,
        faviconUrl: "/settings/favicon?v=1",
      },
    });

    render(<AppSettingsProvider>内容</AppSettingsProvider>);

    await waitFor(() =>
      expect(
        document.head.querySelector<HTMLLinkElement>(
          "link[data-liveboard-favicon='true']",
        )?.href,
      ).toBe("http://api.test/settings/favicon?v=1"),
    );
    expect(apiResourceUrl).toHaveBeenCalledWith("/settings/favicon?v=1");
    expect(
      JSON.parse(
        window.localStorage.getItem("liveboard:site-icon-settings:v1") ?? "{}",
      ),
    ).toMatchObject({ faviconUrl: "/settings/favicon?v=1" });
  });

  it("keeps the same favicon node when cached and revalidated settings match", async () => {
    let resolveSettings:
      | ((value: Awaited<ReturnType<typeof getPublicSettings>>) => void)
      | undefined;
    vi.mocked(getPublicSettings).mockReturnValue(
      new Promise((resolve) => {
        resolveSettings = resolve;
      }),
    );
    window.localStorage.setItem(
      "liveboard:site-icon-settings:v1",
      JSON.stringify({
        faviconUrl: "/settings/favicon?v=7",
        faviconLightUrl: null,
        faviconDarkUrl: null,
      }),
    );

    render(<AppSettingsProvider>内容</AppSettingsProvider>);
    const restored = document.head.querySelector<HTMLLinkElement>(
      "link[data-liveboard-favicon-variant='default']",
    );

    resolveSettings?.({
      settings: {
        ...settingsResult.settings,
        faviconUrl: "/settings/favicon?v=7",
      },
    });
    await waitFor(() =>
      expect(setAppTimeZone).toHaveBeenCalledWith("Asia/Shanghai"),
    );

    expect(
      document.head.querySelector(
        "link[data-liveboard-favicon-variant='default']",
      ),
    ).toBe(restored);
  });

  it("does not replace favicon nodes when applying unchanged settings", () => {
    const iconSettings = {
      faviconUrl: "/settings/favicon?v=1",
      faviconLightUrl: "/settings/favicon/light?v=2",
      faviconDarkUrl: "/settings/favicon/dark?v=3",
    };
    setAppIconSettings(iconSettings);
    const initialLinks = Array.from(
      document.head.querySelectorAll("link[data-liveboard-favicon='true']"),
    );

    setAppIconSettings(iconSettings);

    expect(
      Array.from(
        document.head.querySelectorAll("link[data-liveboard-favicon='true']"),
      ),
    ).toEqual(initialLinks);
  });

  it("replaces the uploaded favicon with one consistent default URL", () => {
    setAppFavicon("/settings/favicon?v=1");
    setAppFavicon(null);

    expect(
      document.head
        .querySelector<HTMLLinkElement>("link[data-liveboard-favicon='true']")
        ?.getAttribute("href"),
    ).toBe("/favicon.ico?v=liveboard-c3");
    expect(
      window.localStorage.getItem("liveboard:site-icon-settings:v1"),
    ).toBeNull();
  });

  it("restores the built-in dark icon only when no default upload overrides it", () => {
    setAppIconSettings({
      faviconUrl: null,
      faviconLightUrl: "/settings/favicon/light?v=3",
      faviconDarkUrl: null,
    });
    const dark = () =>
      document.head.querySelector(
        "link[data-liveboard-favicon-variant='dark']",
      );
    const light = document.head.querySelectorAll(
      "link[media='(prefers-color-scheme: light)']",
    );
    expect(light).toHaveLength(1);
    expect(light[0]).toHaveAttribute(
      "href",
      "http://api.test/settings/favicon/light?v=3",
    );
    expect(dark()).toHaveAttribute("href", "/favicon-dark.png?v=liveboard-c3");
    setAppFavicon("/settings/favicon?v=4");
    expect(dark()).toBeNull();
    setAppFavicon(null);
    expect(dark()).toHaveAttribute("href", "/favicon-dark.png?v=liveboard-c3");
    expect(document.documentElement).toHaveAttribute(
      "data-site-brand-icon-light",
    );
    expect(document.documentElement).not.toHaveAttribute(
      "data-site-brand-icon-dark",
    );
  });

  it("installs optional light and dark variants for favicons and brand marks", () => {
    setAppIconSettings({
      faviconUrl: "/settings/favicon?v=1",
      faviconLightUrl: "/settings/favicon/light?v=2",
      faviconDarkUrl: "/settings/favicon/dark?v=3",
    });

    const links = Array.from(
      document.head.querySelectorAll<HTMLLinkElement>(
        "link[data-liveboard-favicon='true']",
      ),
    );
    expect(links).toHaveLength(3);
    expect(links[1]).toHaveAttribute("media", "(prefers-color-scheme: light)");
    expect(links[2]).toHaveAttribute("media", "(prefers-color-scheme: dark)");
    expect(document.documentElement).toHaveAttribute(
      "data-site-brand-icon-light",
      "true",
    );
    expect(document.documentElement).toHaveAttribute(
      "data-site-brand-icon-dark",
      "true",
    );
  });

  it("removes conflicting route-level favicon declarations", () => {
    const conflicting = document.createElement("link");
    conflicting.rel = "icon";
    conflicting.href = "/old-page-icon.png";
    document.head.appendChild(conflicting);

    setAppFavicon("/settings/favicon?v=2");

    expect(document.head.querySelectorAll("link[rel~='icon']")).toHaveLength(1);
  });

  it("does not update state after unmounting", async () => {
    let resolveSettings: ((value: typeof settingsResult) => void) | undefined;
    vi.mocked(getPublicSettings).mockReturnValue(
      new Promise((resolve) => {
        resolveSettings = resolve;
      }),
    );
    const view = render(<AppSettingsProvider>内容</AppSettingsProvider>);

    view.unmount();
    resolveSettings?.(settingsResult);
    await Promise.resolve();

    expect(setAppTimeZone).not.toHaveBeenCalled();
  });
});
