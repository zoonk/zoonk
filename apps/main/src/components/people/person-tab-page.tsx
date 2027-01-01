import { type PersonParams, openPersonTab, readPerson } from "@/lib/people/read-person";
import { PersonTabContent } from "@zoonk/learner-web/people/person-tab-content";
import { type PersonTab } from "@zoonk/learner-web/people/person-tab-list";

/** `tab` is null for the page itself, which opens on the first with something in it. */
export async function PersonTabPage({
  params,
  tab: asked,
}: {
  params: PersonParams;
  tab: PersonTab | null;
}) {
  const { language, person } = await readPerson(params);
  const tab = person && openPersonTab({ asked, language, person });
  return tab && <PersonTabContent person={person} tab={tab} />;
}
