import { JoinColleague, NoSuchCode, TooManyCodes } from "@/components/practice/join-screens";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { openCode } from "@zoonk/core/practice/join-colleague";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/together/[code]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Practice with a colleague") };
}

async function Invite({ params }: Pick<Props, "params">) {
  const { code, company } = await params;
  const opened = await openCode({ code, company });

  if (opened.status === "ready" && opened.data.isPaused) {
    return <TooManyCodes company={company} />;
  }

  return opened.status === "ready" && opened.data.invite ? (
    <JoinColleague code={code} company={company} invite={opened.data.invite} />
  ) : (
    <NoSuchCode company={company} />
  );
}

export default function JoinPage({ params }: Props) {
  return (
    <Suspense fallback={<PracticeSkeleton />}>
      <Invite params={params} />
    </Suspense>
  );
}
