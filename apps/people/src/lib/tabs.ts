import { type PublicPerson } from "@zoonk/core/people/public/contract";

export type TabName = "experience" | "interests" | "projects" | "skills";

const TABS = [
  { has: ({ experience }: PublicPerson) => experience.length > 0, name: "experience" },
  { has: ({ projects }: PublicPerson) => projects.length > 0, name: "projects" },
  { has: ({ skills }: PublicPerson) => skills.length > 0, name: "skills" },
  { has: ({ interests }: PublicPerson) => interests.length > 0, name: "interests" },
] as const satisfies readonly { has: (person: PublicPerson) => boolean; name: TabName }[];

export type Tab = { href: string; name: TabName };

/** Only the tabs with something in them: an empty one would say what somebody lacks. The first is their home. */
export function listTabs(person: PublicPerson): Tab[] {
  return TABS.filter(({ has }) => has(person)).map(({ name }, index) => ({
    href: index === 0 ? "/" : `/${name}`,
    name,
  }));
}
