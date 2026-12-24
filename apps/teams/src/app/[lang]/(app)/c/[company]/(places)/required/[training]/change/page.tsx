import { ChangeMeans, LawChanged, useChangeTitle } from "@/components/required/law-changed";
import { getMyPlace } from "@/lib/my-company";
import { getRequirementPath } from "@/lib/required-paths";
import { getLawChange } from "@/lib/required-reads";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/[training]/change">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({ description: "Title of a page about a change in a law.", message: "What changes" }),
  };
}

function ChangeTitle(props: Parameters<typeof useChangeTitle>[0]) {
  return useChangeTitle(props);
}

async function Change({ params }: Pick<Props, "params">) {
  const [{ address }, { training }] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    params,
  ]);

  const change = await getLawChange(address, training);

  return (
    <PlaceChildPage
      back={{ href: getRequirementPath(address, training), label: change.title }}
      className="gap-9"
      subtitle={<ChangeMeans cardId={change.cardId} changes={change.changes} />}
      title={<ChangeTitle {...change} />}
    >
      <LawChanged change={change} company={address} trainingId={training} />
    </PlaceChildPage>
  );
}

export default function LawChangePage({ params }: Props) {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <Change params={params} />
    </Suspense>
  );
}
