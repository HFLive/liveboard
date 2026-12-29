import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, expect, it } from "vitest";
import { DraftOwner, useLocalDraft } from "./use-local-draft";
function Reply({ thread }: { thread: string }) {
  const [draft, setDraft] = useState({ text: "", anonymous: false });
  useLocalDraft(thread, draft.text ? draft : null, setDraft);
  return (
    <>
      <input
        value={draft.text}
        onChange={(e) => setDraft({ ...draft, text: e.target.value })}
      />
      <input
        type="checkbox"
        checked={draft.anonymous}
        onChange={(e) => setDraft({ ...draft, anonymous: e.target.checked })}
      />
    </>
  );
}
function open(owner: string | null, thread = "one") {
  return render(
    <DraftOwner.Provider value={owner}>
      <Reply thread={thread} />
    </DraftOwner.Provider>,
  );
}
afterEach(() => localStorage.clear());
it("restores a reply and its identity only for the same account and thread", () => {
  const first = open("a");
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "私密草稿" },
  });
  fireEvent.click(screen.getByRole("checkbox"));
  first.unmount();
  for (const other of [
    () => open("b"),
    () => open("a", "two"),
    () => open(null),
  ]) {
    const page = other();
    expect(screen.getByRole("textbox")).toHaveValue("");
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    page.unmount();
  }
  open("a");
  expect(screen.getByRole("textbox")).toHaveValue("私密草稿");
  expect(screen.getByRole("checkbox")).toBeChecked();
});
it("never writes an unowned draft", () => {
  open(null);
  fireEvent.change(screen.getByRole("textbox"), {
    target: { value: "未登录" },
  });
  expect(localStorage.length).toBe(0);
});
