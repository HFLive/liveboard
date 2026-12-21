import { PrivateChatClient } from "../PrivateChatClient";

export default async function PrivateConversationPage({
  params,
}: {
  params: Promise<{ peerId: string }>;
}) {
  const { peerId } = await params;
  return <PrivateChatClient peerId={peerId} />;
}
