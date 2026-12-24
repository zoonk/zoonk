import { FollowedBoard } from "@/components/room/followed-board";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/board/[code]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "What a class sees on a big screen.", message: "Board" }) };
}

async function Board({ params }: Props) {
  const { code } = await params;
  return <FollowedBoard code={code} />;
}

export default function FollowedBoardPage(props: Props) {
  return (
    <Suspense>
      <Board {...props} />
    </Suspense>
  );
}
