import "server-only";
import { type PublicPerson, type PublicProject } from "@zoonk/core/people/public/contract";
import { redirect } from "next/navigation";
import { readThisAddress } from "./read-address";
import { type Tab, type TabName, listTabs } from "./tabs";

/** Whose page this is, or null for an address nobody has. */
export async function openPage(): Promise<{
  person: PublicPerson;
  projects: PublicProject[];
} | null> {
  const found = await readThisAddress();

  if (found?.status === "moved") {
    redirect(found.url);
  }

  return found;
}

/** A tab with nothing in it, or the one their page opens on, has no page of its own. */
export async function openTab(name: TabName): Promise<{ person: PublicPerson; tab: Tab } | null> {
  const page = await openPage();

  if (!page) {
    return null;
  }

  const { person } = page;
  const tab = listTabs(person).find((candidate) => candidate.name === name);

  if (!tab || tab.href === "/") {
    redirect("/");
  }

  return { person, tab };
}
