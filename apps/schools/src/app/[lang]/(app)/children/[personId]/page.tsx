import { ChildDoors } from "@/components/family/child-doors";
import { ChildHead } from "@/components/family/child-head";
import { ChildPageFrame, type OwnChild } from "@/components/family/child-page";
import { getChildPath } from "@/lib/family-paths";
import { PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

type Props = PageProps<"/[lang]/children/[personId]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t({ description: "A family's page about one child.", message: "Your child" }) };
}

async function Child({ child, timeZone }: OwnChild) {
  const t = await getExtracted();

  return (
    <PlaceChildPage
      back={{ href: "/today", label: t("Today") }}
      className="gap-6"
      header={<ChildHead child={child} timeZone={timeZone} />}
    >
      <ChildDoors child={child} />
    </PlaceChildPage>
  );
}

export default function ChildPage({ params }: Props) {
  return (
    <ChildPageFrame
      renderPage={(own) => <Child {...own} />}
      params={params}
      toPath={getChildPath}
    />
  );
}
