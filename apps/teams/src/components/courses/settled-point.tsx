import { getLessonEditPath } from "@/lib/training-paths";
import {
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { StatusMark } from "@zoonk/learn/_components/status-mark";
import { FileMinusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { PlaceLink, type Point } from "./place-link";

/** A rule that's in the course, whose lesson the row opens, or that somebody left out, with why. */
export function SettledPoint({
  company,
  point,
  trainingId,
}: {
  company: string;
  point: Point;
  trainingId: string;
}) {
  const t = useExtracted();
  const { lesson, page, settledBy, state, why, words } = point;
  const isTaught = state === "taught" || state === "practiced";

  const body = (
    <>
      <ListRowLeading>
        {isTaught ? (
          <StatusMark
            label={t({ description: "A lesson teaches this rule.", message: "In the course" })}
            status="done"
          />
        ) : (
          <ListRowIcon>
            <FileMinusIcon />
          </ListRowIcon>
        )}
      </ListRowLeading>
      <ListRowContent className={isTaught ? undefined : "py-2.5"}>
        <ListRowTitle>{words}</ListRowTitle>
        {!isTaught && (
          <ListRowDescription>
            {[
              settledBy &&
                t({
                  description: "Who left something a document says out of a course.",
                  message: "{name} left it out",
                  values: { name: settledBy },
                }),
              why,
            ]
              .filter(Boolean)
              .join(" · ")}
          </ListRowDescription>
        )}
      </ListRowContent>
    </>
  );

  const place = (
    <ListRowTrailing className="shrink-0">
      <PlaceLink company={company} point={point}>
        {page === null ? point.document : t("page {page}", { page: String(page) })}
      </PlaceLink>
    </ListRowTrailing>
  );

  return lesson ? (
    <ListRowLinkWithAction
      action={place}
      href={getLessonEditPath({ company, lessonId: lesson.id, trainingId })}
    >
      {body}
    </ListRowLinkWithAction>
  ) : (
    <ListRow>
      {body}
      {place}
    </ListRow>
  );
}
