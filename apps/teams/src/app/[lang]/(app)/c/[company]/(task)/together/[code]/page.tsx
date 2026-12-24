import { JoinColleague, NoSuchCode } from "@/components/practice/join-screens";
import { PracticeSkeleton } from "@/components/practice/practice-skeleton";
import { getColleagueInvite } from "@/lib/my-practice";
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
  const invite = await getColleagueInvite({ code, company });

  return invite.status === "ready" ? (
    <JoinColleague code={code} company={company} invite={invite.data} />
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
