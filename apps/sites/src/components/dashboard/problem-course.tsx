import { type BrandProblemDetail } from "@zoonk/core/brands/problems/get-brand-problem";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** The course that answers a problem, one press away. */
export function ProblemCourse({ course }: { course: NonNullable<BrandProblemDetail["course"]> }) {
  const t = useExtracted();

  return (
    <ListGroup>
      <ListRowLink href={`/dashboard/courses/${course.id}`}>
        <ListRowIcon>
          <BookOpenIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{course.title}</ListRowTitle>
        </ListRowContent>
        {!course.isReady && (
          <ListRowTrailing className="font-sans">{t("Being written")}</ListRowTrailing>
        )}
      </ListRowLink>
    </ListGroup>
  );
}
