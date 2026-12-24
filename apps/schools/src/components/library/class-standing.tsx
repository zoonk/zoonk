import { getItemStanding } from "@zoonk/core/schools/library/get-item-standing";
import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { getExtracted } from "next-intl/server";

/** How the class stands on what this builds on. Nothing at all before it worked on any of it. */
export async function ClassStanding({
  itemId,
  track,
}: {
  itemId: string;
  track: NonNullable<LibraryPage["track"]>;
}) {
  const [t, { skills }] = await Promise.all([
    getExtracted(),
    getItemStanding({
      classSubjectId: track.classSubjectId,
      itemId,
      taughtItemIds: track.taughtItemIds,
    }),
  ]);

  return (
    skills.length > 0 && (
      <PageSection className="gap-4">
        <PageSectionTitle>
          {t({
            description: "How a class did on what comes before a topic. {name} is the class.",
            message: "{name} so far",
            values: { name: track.className },
          })}
        </PageSectionTitle>
        <ul className="flex flex-col gap-4">
          {skills.map(({ id, knows, name, tried }) => (
            <li className="flex flex-col gap-2" key={id}>
              <span className="flex justify-between gap-3 text-sm">
                <span>{name}</span>
                <span className="text-muted-foreground shrink-0 font-mono text-xs leading-5 tabular-nums">
                  {t({
                    description:
                      "How many students know something, of how many worked on it, such as 24 of 26.",
                    message: "{knows, number} of {tried, number}",
                    values: { knows, tried },
                  })}
                </span>
              </span>
              <Meter>
                <MeterFill className="bg-success" share={knows / tried} />
              </Meter>
            </li>
          ))}
        </ul>
      </PageSection>
    )
  );
}
