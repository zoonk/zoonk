import { FreshVisit } from "@/components/app/fresh-visit";
import { InspectorView } from "@/components/required/inspector-view";
import { getMyPlace } from "@/lib/my-company";
import { getRequiredPath } from "@/lib/required-paths";
import { getInspectorFile, getInspectorLinks, getRequired } from "@/lib/required-reads";
import { getInspectorTitle, getRequiredTitle } from "@/lib/required-words";
import { readShown } from "@/lib/shown-proof";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/required/inspector">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getInspectorTitle() };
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
    getInspectorTitle(),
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
    <Suspense fallback={<RowsSkeleton />}>
      <InspectorFrame {...props} />
    </Suspense>
  );
}
