import { describe, expect, it } from "vitest";
import { mergePrivateMessages } from "./private-chat";
import type { PrivateMessageSummary } from "./types";

function message(
  sequence: number,
  readAt: string | null = null,
): PrivateMessageSummary {
  return {
    id: `m-${sequence}`,
    sequence,
    senderId: "sender",
    content: "hello",
    createdAt: "2026-12-19T12:00:00Z",
    readAt,
  };
}

describe("mergePrivateMessages", () => {
  it("combines overlapping history and refresh pages using stable sequence order", () => {
    expect(
      mergePrivateMessages(
        [message(2), message(3)],
        [message(1), message(2), message(4)],
      ).map(({ sequence }) => sequence),
    ).toEqual([1, 2, 3, 4]);
  });

  it("preserves a read receipt when an earlier polling response arrives late", () => {
    const readAt = "2026-12-19T12:01:00Z";
    expect(mergePrivateMessages([message(1, readAt)], [message(1)])).toEqual([
      message(1, readAt),
    ]);
  });

  it("keeps a contiguous recent range after a refresh skips older messages", () => {
    expect(
      mergePrivateMessages([message(1), message(2)], [message(5), message(6)]),
    ).toEqual([message(5), message(6)]);
    expect(
      mergePrivateMessages([message(5), message(6)], [message(3), message(4)]),
    ).toEqual([message(3), message(4), message(5), message(6)]);
  });
});
