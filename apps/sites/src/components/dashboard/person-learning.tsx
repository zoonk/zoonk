import { type PersonLearning } from "@zoonk/core/brands/people/get-brand-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { useExtracted } from "next-intl";

/** How far someone is in each course they started here. */
export function PersonLearningList({ learning }: { learning: PersonLearning[] }) {
  const t = useExtracted();

  if (learning.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "On one person's page in a company's dashboard: over the courses and plans they started.",
          message: "What they’re learning",
        })}
      </PageSectionTitle>
      <ListGroup>
        {learning.map(({ done, id, title, total }) => (
          <ListRow key={id}>
            <ListRowContent>
              <ListRowTitle>{title ?? t("A personal plan")}</ListRowTitle>
            </ListRowContent>
            {total > 0 && (
              <span className="w-32 shrink-0 self-center">
                <Meter>
                  <MeterFill className="bg-success" share={done / total} />
                </Meter>
                <span className="sr-only">
                  {t("{done} of {total} lessons", { done: String(done), total: String(total) })}
                </span>
              </span>
            )}
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
