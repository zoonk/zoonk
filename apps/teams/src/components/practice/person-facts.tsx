import { type PracticeWritten } from "@/lib/my-practice";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getFirstName } from "@zoonk/utils/first-name";
import { useExtracted } from "next-intl";
import { GoalsToReach } from "./practice-parts";

/** What whoever runs it knows and whoever practices finds out. `hard`: what a team does least, by its goal. */
export function WrittenFacts({
  hard,
  page: { goals, offer, person, secrets },
}: {
  hard?: ReadonlyMap<string, React.ReactNode>;
  page: PracticeWritten;
}) {
  const t = useExtracted();

  return (
    <>
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "On the page of a conversation people practice: what they can truly offer or say in it.",
            message: "What they may offer",
          })}
        </PageSectionTitle>
        <p className="max-w-prose text-pretty">{offer}</p>
      </PageSection>
      <PageSection>
        <PageSectionTitle>
          {t({
            description:
              "On the page of a conversation people practice: what the invented person keeps to themselves, which is another reason each time. {name} is them, such as Diane.",
            message: "What {name} doesn’t say",
            values: { name: getFirstName(person.name) },
          })}
        </PageSectionTitle>
        <ul className="flex max-w-prose flex-col gap-2.5">
          {secrets.map(({ hides }) => (
            <li className="text-pretty" key={hides}>
              {hides}
            </li>
          ))}
        </ul>
      </PageSection>
      <GoalsToReach goals={goals}>{(goal) => hard?.get(goal)}</GoalsToReach>
    </>
  );
}
