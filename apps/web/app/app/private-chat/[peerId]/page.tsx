import { PrivateChatClient } from "../PrivateChatClient";

export const metadata = { title: "私聊" };
export default async function PrivateConversationPage({
  params,
}: {
  params: Promise<{ peerId: string }>;
}) {
  const { peerId } = await params;
  return <PrivateChatClient peerId={peerId} />;
}
