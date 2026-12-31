import { ChildPageFrame, type OwnChild } from "@/components/family/child-page";
import { Conversations } from "@/components/family/conversations";
import { getChildPath } from "@/lib/family-paths";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/children/[personId]/write">;

async function getTitle() {
  const t = await getExtracted();

  return t({
    description: "Asks a parent which teacher, or who else at the school, they write to.",
    message: "Who do you want to write to?",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

async function Write({ child, timeZone }: OwnChild) {
  return (
    <PlaceChildPage
      back={{ href: getChildPath(child.id), label: child.name }}
      measure="column"
      title={await getTitle()}
    >
      <Conversations child={child} timeZone={timeZone} />
    </PlaceChildPage>
  );
}

export default function WritePage({ params }: Props) {
  return (
    <ChildPageFrame
      renderPage={(own) => <Write {...own} />}
      params={params}
      toPath={getChildPath}
    />
  );
}
