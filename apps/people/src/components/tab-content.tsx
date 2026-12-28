import { type PublicPerson } from "@/lib/person";
import { type TabName } from "@/lib/tabs";
import { Experience } from "./experience";
import { Interests } from "./interests";
import { Projects } from "./projects";
import { Skills } from "./skills";

const CONTENT = {
  experience: Experience,
  interests: Interests,
  projects: Projects,
  skills: Skills,
} satisfies Record<TabName, React.ComponentType<{ person: PublicPerson }>>;

export function TabContent({ name, person }: { name: TabName; person: PublicPerson }) {
  const Content = CONTENT[name];
  return <Content person={person} />;
}
