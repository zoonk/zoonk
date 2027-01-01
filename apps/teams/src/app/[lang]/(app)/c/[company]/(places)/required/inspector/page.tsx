import { CompanyChildPage } from "@/components/app/company-child-page";
import { FreshVisit } from "@/components/app/fresh-visit";
import { InspectorView } from "@/components/required/inspector-view";
import { getMyPlace } from "@/lib/my-company";
import { getGroups } from "@/lib/reads";
import { getInspectorFile, getInspectorLinks, getRequired } from "@/lib/required-reads";
import { getInspectorTitle, getRequiredTitle } from "@/lib/required-words";
import { readShown } from "@/lib/shown-proof";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/c/[company]/required/inspector">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getInspectorTitle() };
}

// copied-on-purpose: Next reads a page's title and first look from its own file.
async function Inspector({ params, searchParams }: Props) {
  const [{ address }, query] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    searchParams,
  ]);

  const shown = readShown(query);

  const [file, links, { today, trainings }, groups] = await Promise.all([
    getInspectorFile(address, shown),
    getInspectorLinks(address),
    getRequired(address),
    getGroups(address),
  ]);

  return (
    <FreshVisit>
      <InspectorView
        company={address}
        file={file}
        groups={groups.map(({ id, name }) => ({ id, name }))}
        links={links}
        shown={shown}
        today={today}
        trainings={trainings.map(({ id, picture, title }) => ({ id, picture, title }))}
      />
    </FreshVisit>
  );
}

export default async function InspectorPage({ params, searchParams }: Props) {
  return (
    <CompanyChildPage
      back={{ label: await getRequiredTitle(), path: "/required" }}
      params={params}
      title={await getInspectorTitle()}
    >
      <Inspector params={params} searchParams={searchParams} />
    </CompanyChildPage>
  );
}
