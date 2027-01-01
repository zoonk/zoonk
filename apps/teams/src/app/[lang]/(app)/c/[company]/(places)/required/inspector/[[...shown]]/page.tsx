import { FreshVisit } from "@/components/app/fresh-visit";
import { InspectorView } from "@/components/required/inspector-view";
import { getMyPlace } from "@/lib/my-company";
import { missing } from "@/lib/ready-or-missing";
import { getInspectorFile, getInspectorLinks, getRequired } from "@/lib/required-reads";
import { getInspectorTitle } from "@/lib/required-words";
import { readShown } from "@/lib/shown-proof";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/c/[company]/required/inspector/[[...shown]]">;

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getInspectorTitle() };
}

/** It waits in its layout's place, with the choices over it, so all of it comes at once. */
export default async function InspectorPage({ params }: Props) {
  const [{ address }, { shown: parts }] = await Promise.all([
    getMyPlace({ params, place: "required" }),
    params,
  ]);

  const shown = readShown(parts);

  if (!shown) {
    return missing();
  }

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
        trainings={trainings.map(({ id, picture, title }) => ({ id, picture, title }))}
      />
    </FreshVisit>
  );
}
