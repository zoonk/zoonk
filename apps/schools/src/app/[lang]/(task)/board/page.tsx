import { BoardCode } from "@/components/room/board-code";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "What a class sees on a big screen.", message: "Board" }) };
}

/** For a projector's computer nobody signed in on: a code, and then only what the teacher shows. */
export default function BoardPage() {
  return <BoardCode />;
}
