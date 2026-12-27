"use client";
import { useParams, useRouter } from "next/navigation";
import { ClassroomsClient } from "./ClassroomsClient";
import "./classrooms.css";
import "./studio.css";
export default function ClassroomLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { id } = useParams<{ id?: string }>();
  const router = useRouter();
  return (
    <ClassroomsClient currentId={id} router={router}>
      {children}
    </ClassroomsClient>
  );
}
