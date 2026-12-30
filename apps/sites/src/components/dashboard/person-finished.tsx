import { getViewerDay } from "@/lib/viewer-day";
import { type PageFinish } from "@zoonk/core/brands/people/get-brand-person";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getExtracted } from "next-intl/server";

/** The lessons of the company's page someone finished, the newest first. */
export async function PersonFinishedList({ finished }: { finished: PageFinish[] }) {
  const [t, day] = await Promise.all([getExtracted(), getViewerDay()]);

  if (finished.length === 0) {
    return null;
  }

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "On one person's page in a company's dashboard: over the lessons they finished.",
          message: "Finished",
        })}
      </PageSectionTitle>
      <ListGroup>
        {finished.map(({ finishedAt, lessonId, title }) => (
          <ListRow key={lessonId}>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
            </ListRowContent>
            <ListRowTrailing>{day(finishedAt, { dateStyle: "medium" })}</ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
    </PageSection>
  );
}
