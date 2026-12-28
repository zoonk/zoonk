import "server-only";
import { permanentRedirect, redirect } from "next/navigation";
import { type PublicPerson } from "./person";
import { readThisAddress } from "./read-address";
import { type Tab, type TabName, listTabs } from "./tabs";

/** Whose page this is. An address its owner left sends its visitors on; one nobody has is null. */
export async function openPerson(): Promise<PublicPerson | null> {
  const address = await readThisAddress();

  if (address?.url) {
    permanentRedirect(address.url);
  }

  return address?.person ?? null;
}

/** A tab with nothing in it, or the one their page opens on, has no page of its own. */
export async function openTab(name: TabName): Promise<{ person: PublicPerson; tab: Tab } | null> {
  const person = await openPerson();

  if (!person) {
    return null;
  }

  const tab = listTabs(person).find((candidate) => candidate.name === name);

  if (!tab || tab.href === "/") {
    redirect("/");
  }

  return { person, tab };
}
