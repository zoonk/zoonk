import { FreshVisit } from "@/components/app/fresh-visit";
import { NoteAnswer } from "@/components/notes/note-answer";
import { TheirWords } from "@/components/notes/their-words";
import { getCompanyPath } from "@/lib/company-paths";
import { getNote, getTraining } from "@/lib/my-trainings";
import { readyOrMissing } from "@/lib/ready-or-missing";
import { getDraftPath, getLessonEditPath } from "@/lib/training-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { RowsSkeleton } from "@zoonk/learn/_components/rows-skeleton";
import { PendingTitle, PlaceChildPage } from "@zoonk/learn/shell/place-page";
import { BookOpenIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/courses/notes/[note]">;

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("This isn’t how we do it") };
}

async function Note({ params }: Pick<Props, "params">) {
  const [t, { company, note: noteId }] = await Promise.all([getExtracted(), params]);
  const note = readyOrMissing(await getNote({ company, noteId }));
  const { answer, from, hasPhoto, lesson, trainingId, words } = note;
  // Whoever keeps a course right writes about all of it.
  const course = !lesson && trainingId ? await getTraining({ company, trainingId }) : null;

  return (
    <>
      <figure className="flex flex-col gap-4">
        <blockquote className="border-s-2 ps-4 text-lg wrap-anywhere">
          <TheirWords>{words}</TheirWords>
        </blockquote>
        {hasPhoto && (
          // oxlint-disable-next-line nextjs/no-img-element -- It's read from our private storage for this person alone.
          <img
            alt={t({
              description: "A photo somebody sent of how they do something at work.",
              message: "Their photo",
            })}
            className="max-h-96 self-start rounded-xl"
            src={`/api/notes/${company}/${noteId}`}
          />
        )}
        <figcaption className="text-muted-foreground text-sm">
          {from ??
            t({ description: "Whoever wrote this left their name off.", message: "No name" })}
        </figcaption>
      </figure>
      {lesson && trainingId && (
        <ListGroup>
          <ListRowLink href={getLessonEditPath({ company, lessonId: lesson.id, trainingId })}>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "Row under what a colleague says is wrong in a lesson: opens that lesson to change it.",
                  message: "Open the lesson",
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      )}
      {course?.status === "ready" && (
        <ListGroup>
          <ListRowLink href={getDraftPath({ company, trainingId: course.data.id })}>
            <ListRowIcon>
              <BookOpenIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{course.data.title}</ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      )}
      {answer === null ? (
        <FreshVisit>
          <NoteAnswer company={company} from={from} noteId={noteId} />
        </FreshVisit>
      ) : (
        <p>{t("You answered: {answer}", { answer })}</p>
      )}
    </>
  );
}

/** The lesson it's about. */
async function NoteTitle({ params }: Pick<Props, "params">) {
  const [t, { company, note: noteId }] = await Promise.all([getExtracted(), params]);
  const { lesson } = readyOrMissing(await getNote({ company, noteId }));
  return lesson?.title ?? t("This isn’t how we do it");
}

async function NotePart({ params }: Pick<Props, "params">) {
  const [t, { company }] = await Promise.all([getExtracted(), params]);

  return (
    <PlaceChildPage
      back={{ href: getCompanyPath(company, "/courses"), label: t("Courses") }}
      title={
        <Suspense fallback={<PendingTitle />}>
          <NoteTitle params={params} />
        </Suspense>
      }
    >
      <Suspense fallback={<RowsSkeleton />}>
        <Note params={params} />
      </Suspense>
    </PlaceChildPage>
  );
}

export default function NotePage({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <NotePart params={params} />
    </Suspense>
  );
}
