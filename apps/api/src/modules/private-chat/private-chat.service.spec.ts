import {
  BadRequestException,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { PrivateChatService } from "./private-chat.service";

describe("PrivateChatService", () => {
  const prisma = {
    privateConversation: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
    },
    privateMessage: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      updateManyAndReturn: jest.fn(),
    },
    user: { findUnique: jest.fn(), findFirst: jest.fn() },
    notificationRecipient: { updateMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const notifications = { create: jest.fn() };
  const service = new PrivateChatService(
    prisma as never,
    notifications as never,
    { enabled: false } as never,
  );
  const peer = {
    id: "b",
    username: "b",
    displayName: "B",
    status: "active",
    externalIdentities: [],
  };
  const message = {
    id: "message",
    sequence: 1,
    senderId: "a",
    recipientId: "b",
    content: "private text",
    createdAt: new Date(),
    readAt: null,
  };

  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(
      (callback: (tx: typeof prisma) => unknown) => callback(prisma),
    );
  });

  it("derives a conversation from the authenticated caller and peer", async () => {
    prisma.user.findUnique.mockResolvedValue(peer);
    prisma.privateConversation.findUnique.mockResolvedValue(null);
    expect(await service.messages("admin", "b")).toMatchObject({
      messages: [],
    });
    expect(prisma.privateConversation.findUnique).toHaveBeenCalledWith({
      where: {
        participantOneId_participantTwoId: {
          participantOneId: "admin",
          participantTwoId: "b",
        },
      },
    });
    expect(prisma.privateMessage.findMany).not.toHaveBeenCalled();
    await expect(service.messages(null, "b")).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(service.messages("b", "b")).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it("rejects a pagination cursor from a conversation outside the caller's membership", async () => {
    prisma.privateConversation.findFirst.mockResolvedValue(null);
    await expect(
      service.list("admin", "other-conversation"),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.privateConversation.findMany).not.toHaveBeenCalled();
  });

  it("sends a recipient-only notification without including the message text", async () => {
    prisma.privateMessage.findFirst.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValue(peer);
    prisma.privateConversation.upsert.mockResolvedValue({
      id: "conversation",
      lastSequence: 1,
    });
    prisma.privateMessage.create.mockResolvedValue(message);
    await service.send("a", "b", {
      content: message.content,
      clientId: "retry",
    });
    const [notification, tx] = notifications.create.mock.calls[0]!;
    expect(notification).toMatchObject({
      recipientIds: ["b"],
      targetId: "message",
      href: "/app/private-chat/a",
    });
    expect(JSON.stringify(notification)).not.toContain(message.content);
    expect(tx).toBe(prisma);
  });

  it("returns the original message when the sender retries the same request", async () => {
    prisma.privateMessage.findFirst.mockResolvedValue(message);
    const result = await service.send("a", "b", {
      content: message.content,
      clientId: "retry",
    });
    expect(result.message.id).toBe(message.id);
    expect(prisma.privateConversation.upsert).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it("rejects a new message to an unavailable account without creating a conversation", async () => {
    prisma.privateMessage.findFirst.mockResolvedValue(null);
    prisma.user.findFirst.mockResolvedValue(null);
    await expect(
      service.send("a", "b", { content: "hello", clientId: "new" }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.privateConversation.upsert).not.toHaveBeenCalled();
    expect(notifications.create).not.toHaveBeenCalled();
  });

  it("marks only the caller's incoming messages through the visible sequence", async () => {
    prisma.privateConversation.findUnique.mockResolvedValue({
      id: "conversation",
    });
    prisma.privateMessage.updateManyAndReturn.mockResolvedValue([
      { id: "message" },
    ]);
    await expect(service.read("b", "a", 10)).resolves.toEqual({
      updatedCount: 1,
    });
    expect(prisma.privateMessage.updateManyAndReturn).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          conversationId: "conversation",
          recipientId: "b",
          readAt: null,
          sequence: { lte: 10 },
        },
      }),
    );
    expect(prisma.notificationRecipient.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          userId: "b",
          readAt: null,
          notification: {
            targetType: "private_message",
            targetId: { in: ["message"] },
          },
        },
      }),
    );
  });
});
