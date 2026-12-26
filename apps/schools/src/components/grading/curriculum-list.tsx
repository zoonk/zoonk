import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { BookOpenIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type FollowedRow } from "./curriculum-view";

/** The curricula this school follows, and the way to bring its own. */
export function CurriculumList({
  canChange,
  followed,
}: {
  canChange: boolean;
  followed: readonly FollowedRow[];
}) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>{t("Curriculum")}</PageSectionTitle>
      <ListGroup>
        {followed.map(({ grades, id, name }) => {
          const inside = (
            <>
              <ListRowIcon>
                <BookOpenIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
                <ListRowDescription className="sm:hidden">{grades}</ListRowDescription>
              </ListRowContent>
              <ListRowTrailing className="font-sans max-sm:hidden">{grades}</ListRowTrailing>
            </>
          );

          return canChange ? (
            <ListRowLink href="/settings/grading/curriculum" key={id}>
              {inside}
            </ListRowLink>
          ) : (
            <ListRow className="items-center" key={id}>
              {inside}
            </ListRow>
          );
        })}
        {canChange && (
          <>
            {followed.length === 0 && (
              <ListRowLink href="/settings/grading/curriculum">
                <ListRowIcon>
                  <BookOpenIcon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{t("Pick what each subject follows")}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            )}
            <ListRowLink href="/settings/grading/bring">
              <ListRowIcon>
                <UploadIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>
                  {t({
                    description: "A school adding a curriculum of its own.",
                    message: "Bring your own",
                  })}
                </ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          </>
        )}
      </ListGroup>
    </PageSection>
  );
}
