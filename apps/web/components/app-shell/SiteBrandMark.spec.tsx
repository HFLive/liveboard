import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SiteBrandMark } from "./SiteBrandMark";

describe("SiteBrandMark", () => {
  it.each(["light", "dark"] as const)(
    "prefers the uploaded %s icon and falls back to the matching LiveBoard mark",
    (tone) => {
      const { container } = render(
        <SiteBrandMark className="test-mark" tone={tone} />,
      );
      const mark = container.firstElementChild;

      expect(mark).toHaveClass("site-brand-mark", "test-mark");
      expect(mark).toHaveAttribute("data-brand-tone", tone);
      expect(mark).toHaveStyle({
        backgroundImage: `var(--site-brand-icon-${tone}, none)`,
      });
      expect(mark?.querySelector(".board-mascot")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
    },
  );

  it("keeps the gradient references local to each mascot", () => {
    const { container } = render(
      <>
        <SiteBrandMark tone="light" />
        <SiteBrandMark tone="dark" />
      </>,
    );
    const ids = new Set<string>();
    for (const svg of container.querySelectorAll("svg")) {
      for (const gradient of svg.querySelectorAll("linearGradient")) {
        expect(svg.querySelector(`[fill="url(#${gradient.id})"]`)).toBeTruthy();
        ids.add(gradient.id);
      }
    }
    expect(ids.size).toBe(4);
  });
});
