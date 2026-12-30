import { MissingPage } from "@/components/missing-page";
import { PersonTop } from "@/components/person-frame";
import { TabContent } from "@/components/tab-content";
import { openPage } from "@/lib/open-page";
import { getMissingMetadata, getPersonMetadata } from "@/lib/page-metadata";
import { getPersonJsonLd } from "@/lib/person-json-ld";
import { listTabs } from "@/lib/tabs";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const page = await openPage();
  return page ? getPersonMetadata({ person: page.person }) : getMissingMetadata();
}

export default async function HomePage() {
  const page = await openPage();

  if (!page) {
    return <MissingPage />;
  }

  const { person } = page;
  const [first] = listTabs(person);

  return (
    <PersonTop current={first?.name ?? null} person={person}>
      <JsonLd items={[getPersonJsonLd(person)]} />
      {first && <TabContent name={first.name} person={person} />}
    </PersonTop>
  );
}
