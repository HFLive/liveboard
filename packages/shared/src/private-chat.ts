import type { PrivateMessageSummary } from "./types";

export const PRIVATE_MESSAGE_MAX_LENGTH = 4000;

export function mergePrivateMessages(
  current: PrivateMessageSummary[],
  incoming: PrivateMessageSummary[],
): PrivateMessageSummary[] {
  const messages = new Map(current.map((message) => [message.id, message]));
  for (const message of incoming) {
    const readAt = message.readAt ?? messages.get(message.id)?.readAt ?? null;
    messages.set(message.id, { ...message, readAt });
  }
  const ordered = [...messages.values()].sort(
    (one, two) => one.sequence - two.sequence,
  );
  // A refresh or a send may skip more than one page of new messages. Keep the
  // contiguous newest range so the next history request can recover the gap.
  for (let index = ordered.length - 1; index > 0; index--) {
    if (ordered[index]!.sequence > ordered[index - 1]!.sequence + 1) {
      return ordered.slice(index);
    }
  }
  return ordered;
}
