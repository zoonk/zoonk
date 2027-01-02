import { showPastDay } from "@/lib/school-clock";
import { getGivenPath, getTestPath } from "@/lib/school-paths";
import { type StudentWorkView } from "@zoonk/core/schools/paths/get-paths";
import { LessonPicture } from "@zoonk/learn/_components/lesson-picture";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useExtracted } from "next-intl";
import { FirstRows } from "../look/first-ones";
import { getKindPicture } from "../look/kind-stickers";

const PICTURE = 40;

type Done = StudentWorkView["done"][number];

/** How many they got right, or that they did it. */
function HowItWent({ marks }: Pick<Done, "marks">) {
  const t = useExtracted();

  if (!marks) {
    return (
      <>
        <DoneMark />
        <span className="sr-only">
          {t({
            description:
              "[completion-status] Indicates that a learning item, task, or preparation step is finished.",
            id: "studyItemDone",
            message: "Done",
          })}
        </span>
      </>
    );
  }

  return (
    <>
      <span aria-hidden="true" className="text-foreground text-sm">
        {`${marks.right}/${marks.of}`}
      </span>
      <span className="sr-only">
        {t({
          description: "How many of a few questions a student got right.",
          message: "{right, number} of {of, number} right",
          values: marks,
        })}
      </span>
    </>
  );
}

function DoneRow({
  done: { assignmentId, doneOn, kind, marks, picture, title },
  today,
}: {
  done: Done;
  today: string;
}) {
  const locale = useAppLocale();

  return (
    <ListRowLink href={kind === "test" ? getTestPath(assignmentId) : getGivenPath(assignmentId)}>
      <ListRowLeading>
        <LessonPicture
          className="size-9"
          picture={picture ?? getKindPicture(kind)}
          size={PICTURE}
        />
      </ListRowLeading>
      <ListRowBody>
        <ListRowContent>
          <ListRowTitle>{title}</ListRowTitle>
          <ListRowDescription className="first-letter:uppercase">
            {showPastDay({ day: doneOn, locale, today })}
          </ListRowDescription>
        </ListRowContent>
        <ListRowTrailing>
          <HowItWent marks={marks} />
        </ListRowTrailing>
      </ListRowBody>
    </ListRowLink>
  );
}

/** What a student did, the newest first. Nothing here says what they didn't. */
export function StudentDone({ done, today }: { done: readonly Done[]; today: string }) {
  const t = useExtracted();

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description:
            "[heading] The lessons, exercises and tests a student did, the newest first.",
          message: "What they did",
        })}
      </PageSectionTitle>
      <ListGroup>
        <FirstRows
          rows={done.map((one) => (
            <DoneRow done={one} key={one.assignmentId} today={today} />
          ))}
        />
      </ListGroup>
    </PageSection>
  );
}
