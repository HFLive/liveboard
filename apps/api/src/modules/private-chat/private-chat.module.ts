import { Module } from "@nestjs/common";
import { NotificationsModule } from "../notifications/notifications.module";
import { PrivateChatController } from "./private-chat.controller";
import { PrivateChatService } from "./private-chat.service";

@Module({
  imports: [NotificationsModule],
  controllers: [PrivateChatController],
  providers: [PrivateChatService],
})
export class PrivateChatModule {}
