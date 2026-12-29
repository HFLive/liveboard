import { Suspense } from "react";
import {
  NotificationsClient,
  NotificationsSkeleton,
} from "./NotificationsClient";

export const metadata = { title: "消息" };
export default function MessagesPage() {
  return (
    <Suspense fallback={<NotificationsSkeleton />}>
      <NotificationsClient />
    </Suspense>
  );
}
