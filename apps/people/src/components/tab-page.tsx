import { openTab } from "@/lib/open-page";
import { getMissingMetadata, getPersonMetadata } from "@/lib/page-metadata";
import { getTabTitles } from "@/lib/tab-titles";
import { type TabName } from "@/lib/tabs";
import { type Metadata } from "next";
import { MissingPage } from "./missing-page";
import { PersonTop } from "./person-frame";
import { TabContent } from "./tab-content";

export async function getTabMetadata(name: TabName): Promise<Metadata> {
  const [page, titles] = await Promise.all([openTab(name), getTabTitles()]);

  return page
    ? getPersonMetadata({ path: page.tab.href, person: page.person, title: titles[name] })
    : getMissingMetadata();
}

export async function TabPage({ name }: { name: TabName }) {
  const page = await openTab(name);

  if (!page) {
    return <MissingPage />;
  }

  return (
    <PersonTop current={name} person={page.person}>
      <TabContent name={name} person={page.person} />
    </PersonTop>
  );
}
