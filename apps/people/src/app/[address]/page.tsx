import { MissingPage } from "@/components/missing-page";
import { PersonTop } from "@/components/person-frame";
import { TabContent } from "@/components/tab-content";
import { openPerson } from "@/lib/open-page";
import { getMissingMetadata, getPersonMetadata } from "@/lib/page-metadata";
import { getPersonJsonLd } from "@/lib/person-json-ld";
import { listTabs } from "@/lib/tabs";
import { JsonLd } from "@zoonk/ui/components/json-ld";
import { type Metadata } from "next";

export async function generateMetadata(): Promise<Metadata> {
  const person = await openPerson();
  return person ? getPersonMetadata({ person }) : getMissingMetadata();
}

export default async function HomePage() {
  const person = await openPerson();

  if (!person) {
    return <MissingPage />;
  }

  const [first] = listTabs(person);

  return (
    <PersonTop current={first?.name ?? null} person={person}>
      <JsonLd items={[getPersonJsonLd(person)]} />
      {first && <TabContent name={first.name} person={person} />}
    </PersonTop>
  );
}
