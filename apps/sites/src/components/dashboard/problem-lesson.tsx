import { type BrandProblemDetail } from "@zoonk/core/brands/problems/get-brand-problem";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { BookOpenIcon } from "lucide-react";

/** The lesson that answers what people asked. */
export function ProblemLesson({ lesson }: { lesson: NonNullable<BrandProblemDetail["lesson"]> }) {
  return (
    <ListGroup>
      <ListRowLink href={`/dashboard/courses/${lesson.courseId}`}>
        <ListRowIcon>
          <BookOpenIcon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{lesson.title}</ListRowTitle>
        </ListRowContent>
      </ListRowLink>
    </ListGroup>
  );
}
