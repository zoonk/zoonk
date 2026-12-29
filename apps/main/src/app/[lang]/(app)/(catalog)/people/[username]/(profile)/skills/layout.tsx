import { readPerson } from "@/lib/people/read-person";
import { PersonTabContent } from "@zoonk/learner-web/people/person-tab-content";

type Props = LayoutProps<"/[lang]/people/[username]/skills">;

/** The list stays under a skill opened from it. */
export default async function PersonSkillsLayout({ children, params }: Props) {
  const { person } = await readPerson(params);

  return (
    person && (
      <>
        <PersonTabContent person={person} tab="skills" />
        {children}
      </>
    )
  );
}
