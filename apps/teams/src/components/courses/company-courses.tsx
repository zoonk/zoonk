import { CourseShelf } from "@/components/library/course-shelf";
import { getCompanyPath } from "@/lib/company-paths";
import { getTrainingPath } from "@/lib/lead-paths";
import { PATHS_PATH } from "@/lib/month-paths";
import { getNotes, getProposals, getTrainings } from "@/lib/my-trainings";
import {
  DOCUMENTS_PATH,
  getChangesPath,
  getDraftPath,
  getNotePath,
  getProposalPath,
} from "@/lib/training-paths";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import {
  BookOpenIcon,
  CalendarDaysIcon,
  FlagIcon,
  type LucideIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";
import { CourseBox } from "./course-box";

type Ready<Read extends (...args: never[]) => Promise<unknown>> =
  Extract<Awaited<ReturnType<Read>>, { status: "ready" }> extends { data: infer Data }
    ? Data
    : never;

type Training = Ready<typeof getTrainings>[number];

type ToRead = {
  description?: string | null;
  end?: string;
  href: string;
  icon: LucideIcon;
  id: string;
  title: string;
};

/** Only what waits for a person: what their AI asks, a draft, a change and what somebody says is wrong. */
async function listToRead(company: string, trainings: readonly Training[]): Promise<ToRead[]> {
  const [t, proposals, notes] = await Promise.all([
    getExtracted(),
    getProposals(company),
    getNotes(company),
  ]);

  const countLessons = (count: number) =>
    t("{count, plural, one {# lesson} other {# lessons}}", { count });

  return [
    ...(proposals.status === "ready" ? proposals.data : []).map(({ id, title, via }) => ({
      description: via
        ? t({
            description: "Under something an AI asked for. {tool} is the AI, such as Claude.",
            message: "From {tool}",
            values: { tool: via },
          })
        : t("From your AI"),
      href: getProposalPath({ company, proposalId: id }),
      icon: SparklesIcon,
      id,
      title: title ?? t("Something your AI asks for"),
    })),
    ...(notes.status === "ready" ? notes.data : []).map(({ from, id, lesson, words }) => ({
      description: [from, lesson?.title].filter(Boolean).join(" · "),
      href: getNotePath({ company, noteId: id }),
      icon: FlagIcon,
      id,
      title: words,
    })),
    ...trainings
      .filter(({ open, state }) => state === "ready" && open > 0)
      .map(({ id, open, title }) => ({
        description: t({
          description: "Under a course people take: its document says something new.",
          message: "Its document changed",
        }),
        end: t("{count, plural, one {# thing} other {# things}}", { count: open }),
        href: getChangesPath({ company, trainingId: id }),
        icon: RefreshCwIcon,
        id,
        title,
      })),
    ...trainings
      .filter(({ isOurs, state }) => state === "draft" && !isOurs)
      .map(({ id, lessons, title, writing }) => ({
        description: writing ? t("Being written") : null,
        end: lessons > 0 ? countLessons(lessons) : undefined,
        href: getDraftPath({ company, trainingId: id }),
        icon: BookOpenIcon,
        id,
        title,
      })),
  ];
}

function ToReadRow({ row: { description, end, href, icon: Icon, title } }: { row: ToRead }) {
  return (
    <ListRowLink
      end={
        <ListRowTrailing>
          {end}
          <RowChevron />
        </ListRowTrailing>
      }
      href={href}
    >
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent className={description ? "py-2.5" : undefined}>
        <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
        {description && <ListRowDescription>{description}</ListRowDescription>}
      </ListRowContent>
    </ListRowLink>
  );
}

async function YourRow({
  href,
  training: { isRequired, keeper, lessons, state, title },
}: {
  href: string;
  training: Training;
}) {
  const t = await getExtracted();
  const isWaiting = state === "draft";

  return (
    <ListRowLink
      end={
        <ListRowTrailing>
          {lessons > 0 &&
            t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
          {keeper ? <PersonAvatar person={keeper} /> : <RowChevron />}
        </ListRowTrailing>
      }
      href={href}
    >
      <ListRowIcon>{isRequired ? <ShieldCheckIcon /> : <BookOpenIcon />}</ListRowIcon>
      <ListRowContent className={isWaiting ? "py-2.5" : undefined}>
        <ListRowTitle>{title}</ListRowTitle>
        {isWaiting && (
          <ListRowDescription>
            {t({
              description:
                "Beside a law's course that can't be given yet, since the company has to say something first, such as its policy.",
              message: "Needs your part",
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
    </ListRowLink>
  );
}

/** Every course the company has, for whoever writes them: what waits for somebody first. */
export async function CompanyCourses({
  company,
  seesProgress,
}: {
  company: string;
  /** A course opens on how it goes. For whoever only writes, on its lessons. */
  seesProgress: boolean;
}) {
  const [t, found] = await Promise.all([getExtracted(), getTrainings(company)]);

  if (found.status !== "ready") {
    return null;
  }

  const toRead = await listToRead(company, found.data);
  // A law's course of ours is never a draft to read: until it's given, it waits for the company's own part.
  const yours = found.data.filter(
    ({ isOurs, open, state }) => (isOurs || state === "ready") && open === 0,
  );

  return (
    <>
      <CourseBox company={company} />
      {toRead.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over courses and changes that wait for somebody to read them.",
              message: "To read",
            })}
          </PageSectionTitle>
          <ListGroup>
            {toRead.map((row) => (
              <ToReadRow key={row.id} row={row} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>
            {t({ description: "Title over the courses a company has.", message: "Yours" })}
          </PageSectionTitle>
          <LearnLink
            className={buttonVariants({
              className: "edge -me-(--edge-pull)",
              size: "sm",
              variant: "ghost",
            })}
            href={getCompanyPath(company, DOCUMENTS_PATH)}
          >
            {t("Documents")}
          </LearnLink>
        </PageSectionHeader>
        <ListGroup>
          {yours.map((training) => (
            <YourRow
              href={
                // One of ours on a law has a page that shows it to whoever may read it, with how it goes beside.
                seesProgress && !training.isOurs
                  ? getTrainingPath(company, training.id)
                  : getDraftPath({ company, trainingId: training.id })
              }
              key={training.id}
              training={training}
            />
          ))}
          <ListRowLink href={getCompanyPath(company, PATHS_PATH)}>
            <ListRowIcon>
              <CalendarDaysIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({
                  description:
                    "The page of what each new person at a company gets in their first month.",
                  message: "First months",
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      </PageSection>
      <CourseShelf company={company} />
    </>
  );
}
