import { FreshVisit } from "@/components/app/fresh-visit";
import { BringPast } from "@/components/required/bring-past";
import { PastLists } from "@/components/required/past-lists";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getPastLists } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/past">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "Row that brings in what people were taught before the company used Zoonk.",
    message: "Training from before Zoonk",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Past({ params }: Pick<Props, "params">) {
  const { address } = await getMyPlace({ params, place: "required" });

  return (
    <>
      <FreshVisit>
        <BringPast company={address} />
      </FreshVisit>
      <PastLists company={address} lists={await getPastLists(address)} />
    </>
  );
}

async function PastFrame({ params }: Props) {
  const [required, title, { company }] = await Promise.all([
    getRequiredTitle(),
    getTitle(),
    params,
  ]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company), label: required }}
      className="gap-9"
      measure="column"
      title={title}
    >
      <Suspense fallback={null}>
        <Past params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function PastPage(props: Props) {
  return (
    <Suspense fallback={<RowsSkeleton />}>
      <PastFrame {...props} />
    </Suspense>
  );
}
