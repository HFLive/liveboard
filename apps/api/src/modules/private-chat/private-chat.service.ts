import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import {
  PRIVATE_MESSAGE_MAX_LENGTH,
  type PrivateChatPeer,
  type PrivateConversationList,
  type PrivateMessagePage,
  type PrivateMessageSummary,
} from "@liveboard/shared";
import { Prisma, type PrivateMessage } from "@prisma/client";
import {
  HFLIVE_ISSUER,
  HfliveAuthConfig,
} from "../hflive-auth/hflive-auth.config";
import { NotificationsService } from "../notifications/notifications.service";
import { PrismaService } from "../prisma/prisma.service";

const peerSelect = {
  id: true,
  username: true,
  displayName: true,
  identityLabel: true,
  realName: true,
  status: true,
  avatarUpdatedAt: true,
  externalIdentities: {
    where: { issuer: HFLIVE_ISSUER },
    select: { picture: true },
  },
} satisfies Prisma.UserSelect;

type PeerRow = Prisma.UserGetPayload<{ select: typeof peerSelect }>;
const PAGE_SIZE = 50;

function pair(userId: string, peerId: string) {
  if (userId === peerId)
    throw new BadRequestException("不能给自己发送私聊消息");
  const [participantOneId, participantTwoId] = [userId, peerId].sort();
  return {
    participantOneId: participantOneId!,
    participantTwoId: participantTwoId!,
  };
}

function messageSummary(message: PrivateMessage): PrivateMessageSummary {
  return {
    id: message.id,
    sequence: message.sequence,
    senderId: message.senderId,
    content: message.content,
    createdAt: message.createdAt.toISOString(),
    readAt: message.readAt?.toISOString() ?? null,
  };
}

@Injectable()
export class PrivateChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly hfliveConfig: HfliveAuthConfig,
  ) {}

  async contacts(userId: string | null, query = "") {
    const actor = this.requireUserId(userId);
    if (typeof query !== "string" || query.length > 120) {
      throw new BadRequestException("搜索内容过长");
    }
    const term = query.trim();
    const rows = await this.prisma.user.findMany({
      where: {
        id: { not: actor },
        status: "active",
        ...(term
          ? {
              OR: [
                { displayName: { contains: term, mode: "insensitive" } },
                { username: { contains: term, mode: "insensitive" } },
                { realName: { contains: term, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      select: peerSelect,
      orderBy: [{ displayName: "asc" }, { id: "asc" }],
      take: 30,
    });
    return { contacts: rows.map((row) => this.peerSummary(row)) };
  }

  async list(
    userId: string | null,
    cursor?: string,
  ): Promise<PrivateConversationList> {
    const actor = this.requireUserId(userId);
    const membership = {
      OR: [{ participantOneId: actor }, { participantTwoId: actor }],
    };
    if (
      cursor &&
      !(await this.prisma.privateConversation.findFirst({
        where: { ...membership, id: cursor },
        select: { id: true },
      }))
    ) {
      throw new NotFoundException("会话不存在");
    }
    const rows = await this.prisma.privateConversation.findMany({
      where: {
        ...membership,
        messages: { some: {} },
      },
      orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      take: PAGE_SIZE + 1,
      include: {
        participantOne: { select: peerSelect },
        participantTwo: { select: peerSelect },
        messages: { orderBy: { sequence: "desc" }, take: 1 },
        _count: {
          select: { messages: { where: { recipientId: actor, readAt: null } } },
        },
      },
    });
    const page = rows.slice(0, PAGE_SIZE);
    return {
      conversations: page.flatMap((row) => {
        const latest = row.messages[0];
        return latest
          ? [
              {
                peer: this.peerSummary(
                  row.participantOneId === actor
                    ? row.participantTwo
                    : row.participantOne,
                ),
                latestMessage: messageSummary(latest),
                unreadCount: row._count.messages,
              },
            ]
          : [];
      }),
      nextCursor: rows.length > PAGE_SIZE ? page.at(-1)!.id : null,
    };
  }

  async messages(
    userId: string | null,
    peerId: string,
    before?: string,
  ): Promise<PrivateMessagePage> {
    const actor = this.requireUserId(userId);
    const participants = pair(actor, peerId);
    const boundary = before === undefined ? undefined : Number(before);
    if (
      boundary !== undefined &&
      (!Number.isSafeInteger(boundary) ||
        boundary <= 0 ||
        boundary > 2147483647)
    ) {
      throw new BadRequestException("消息分页参数无效");
    }
    const [peer, conversation] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: peerId },
        select: peerSelect,
      }),
      this.prisma.privateConversation.findUnique({
        where: { participantOneId_participantTwoId: participants },
      }),
    ]);
    if (!peer || (peer.status !== "active" && !conversation)) {
      throw new NotFoundException("成员不存在或不可用");
    }
    const rows = conversation
      ? await this.prisma.privateMessage.findMany({
          where: {
            conversationId: conversation.id,
            ...(boundary ? { sequence: { lt: boundary } } : {}),
          },
          orderBy: { sequence: "desc" },
          take: PAGE_SIZE + 1,
        })
      : [];
    return {
      peer: this.peerSummary(peer),
      messages: rows.slice(0, PAGE_SIZE).reverse().map(messageSummary),
      hasOlder: rows.length > PAGE_SIZE,
    };
  }

  async send(
    userId: string | null,
    peerId: string,
    input: { content: string; clientId: string },
  ) {
    const actor = this.requireUserId(userId);
    const participants = pair(actor, peerId);
    const content = input.content.trim();
    if (!content || content.length > PRIVATE_MESSAGE_MAX_LENGTH) {
      throw new BadRequestException("请输入 1–4000 字的消息");
    }
    const send = () =>
      this.prisma.$transaction(async (tx) => {
        const existing = await tx.privateMessage.findFirst({
          where: {
            conversation: participants,
            senderId: actor,
            clientId: input.clientId,
          },
        });
        if (existing) {
          if (existing.content !== content)
            throw new ConflictException("消息已发送，请重新编辑后发送");
          return existing;
        }
        const peer = await tx.user.findFirst({
          where: { id: peerId, status: "active" },
          select: { id: true },
        });
        if (!peer) throw new NotFoundException("成员不存在或不可用");
        const conversation = await tx.privateConversation.upsert({
          where: { participantOneId_participantTwoId: participants },
          create: { ...participants, lastSequence: 1 },
          update: { lastSequence: { increment: 1 } },
        });
        const message = await tx.privateMessage.create({
          data: {
            conversationId: conversation.id,
            senderId: actor,
            recipientId: peerId,
            sequence: conversation.lastSequence,
            clientId: input.clientId,
            content,
          },
        });
        await this.notifications.create(
          {
            type: "private_message",
            category: "interaction",
            actorId: actor,
            targetType: "private_message",
            targetId: message.id,
            title: "新的私聊消息",
            detail: "有成员向你发送了私聊消息。",
            href: `/app/private-chat/${encodeURIComponent(actor)}`,
            recipientIds: [peerId],
          },
          tx,
        );
        return message;
      });
    let message: PrivateMessage;
    try {
      message = await send();
    } catch (error) {
      // 同时创建会话或重试同一发送请求时，唯一约束让其中一笔事务回滚。
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2002"
      )
        throw error;
      message = await send();
    }
    return { message: messageSummary(message) };
  }

  async read(userId: string | null, peerId: string, through: number) {
    const actor = this.requireUserId(userId);
    const participants = pair(actor, peerId);
    const conversation = await this.prisma.privateConversation.findUnique({
      where: { participantOneId_participantTwoId: participants },
      select: { id: true },
    });
    if (!conversation) return { updatedCount: 0 };
    return this.prisma.$transaction(async (tx) => {
      const rows = await tx.privateMessage.updateManyAndReturn({
        where: {
          conversationId: conversation.id,
          recipientId: actor,
          readAt: null,
          sequence: { lte: through },
        },
        data: { readAt: new Date() },
        select: { id: true },
      });
      // 通知不保存私聊正文；仅同步实际被本次操作标为已读的消息。
      for (let start = 0; start < rows.length; start += 500) {
        await tx.notificationRecipient.updateMany({
          where: {
            userId: actor,
            readAt: null,
            notification: {
              targetType: "private_message",
              targetId: {
                in: rows.slice(start, start + 500).map((row) => row.id),
              },
            },
          },
          data: { readAt: new Date() },
        });
      }
      return { updatedCount: rows.length };
    });
  }

  private requireUserId(userId: string | null) {
    if (!userId) throw new UnauthorizedException("Missing session");
    return userId;
  }

  private peerSummary(user: PeerRow): PrivateChatPeer {
    const identity = this.hfliveConfig.enabled
      ? user.externalIdentities[0]
      : null;
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      status: user.status,
      identityLabel: identity ? user.identityLabel : null,
      realName: identity ? user.realName : null,
      avatarUrl: identity
        ? identity.picture
        : user.avatarUpdatedAt
          ? `/auth/avatar/${user.id}?v=${user.avatarUpdatedAt.getTime()}`
          : null,
    };
  }
}
