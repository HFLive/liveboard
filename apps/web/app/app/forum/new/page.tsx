import { NewForumThreadClient } from "./NewForumThreadClient";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "发帖" };

export default async function NewForumThreadPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const { category } = await searchParams;
  return <NewForumThreadClient key={category} initialCategory={category} />;
}
