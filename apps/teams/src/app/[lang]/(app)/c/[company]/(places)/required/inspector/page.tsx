import { FreshVisit } from "@/components/app/fresh-visit";
import { InspectorView } from "@/components/required/inspector-view";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getInspectorFile, getInspectorLinks, getRequired } from "@/lib/required-reads";
import { getRequiredTitle } from "@/lib/required-words";
import { readShown } from "@/lib/shown-proof";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage, PlaceChildPageSkeleton } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/inspector">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description:
      "Row that opens what a company hands to a government inspector who asks for proof of training.",
    message: "Proof for an inspector",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Inspector({ params, searchParams }: Props) {
  const [{ address }, query] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    searchParams,
  ]);

  const shown = readShown(query);

  const [file, links, { today, trainings }] = await Promise.all([
    getInspectorFile(address, shown),
    getInspectorLinks(address),
    getRequired(address),
  ]);

  return (
    <FreshVisit>
      <InspectorView
        company={address}
        file={file}
        links={links}
        shown={shown}
        today={today}
        trainings={trainings.map(({ id, title }) => ({ id, title }))}
      />
    </FreshVisit>
  );
}

async function InspectorFrame({ params, searchParams }: Props) {
  const [required, title, { company }] = await Promise.all([
    getRequiredTitle(),
    getTitle(),
    params,
  ]);

  return (
    <PlaceChildPage
      back={{ href: getRequiredPath(company), label: required }}
      className="gap-9"
      title={title}
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Inspector params={params} searchParams={searchParams} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function InspectorPage(props: Props) {
  return (
    <Suspense fallback={<PlaceChildPageSkeleton />}>
      <InspectorFrame {...props} />
    </Suspense>
  );
}
