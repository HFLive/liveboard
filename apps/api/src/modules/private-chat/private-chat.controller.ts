import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { IsInt, IsString, Matches, Max, MaxLength, Min } from "class-validator";
import { PRIVATE_MESSAGE_MAX_LENGTH } from "@liveboard/shared";
import { CurrentUserId } from "../../common/current-user-id.decorator";
import { PrivateChatService } from "./private-chat.service";

class SendMessageDto {
  @IsString()
  @MaxLength(PRIVATE_MESSAGE_MAX_LENGTH)
  content!: string;

  @IsString()
  @Matches(/^[a-zA-Z0-9_-]{1,100}$/)
  clientId!: string;
}

class ReadMessagesDto {
  @IsInt()
  @Min(1)
  @Max(2147483647)
  through!: number;
}

@Controller("private-chat")
export class PrivateChatController {
  constructor(private readonly chat: PrivateChatService) {}

  @Get("contacts")
  @Header("Cache-Control", "private, no-store")
  contacts(@CurrentUserId() userId: string | null, @Query("q") query?: string) {
    return this.chat.contacts(userId, query);
  }

  @Get()
  @Header("Cache-Control", "private, no-store")
  list(
    @CurrentUserId() userId: string | null,
    @Query("cursor") cursor?: string,
  ) {
    return this.chat.list(userId, cursor);
  }

  @Get(":peerId")
  @Header("Cache-Control", "private, no-store")
  messages(
    @CurrentUserId() userId: string | null,
    @Param("peerId") peerId: string,
    @Query("before") before?: string,
  ) {
    return this.chat.messages(userId, peerId, before);
  }

  @Post(":peerId")
  @Header("Cache-Control", "private, no-store")
  send(
    @CurrentUserId() userId: string | null,
    @Param("peerId") peerId: string,
    @Body() body: SendMessageDto,
  ) {
    return this.chat.send(userId, peerId, body);
  }

  @Post(":peerId/read")
  @Header("Cache-Control", "private, no-store")
  read(
    @CurrentUserId() userId: string | null,
    @Param("peerId") peerId: string,
    @Body() body: ReadMessagesDto,
  ) {
    return this.chat.read(userId, peerId, body.through);
  }
}
