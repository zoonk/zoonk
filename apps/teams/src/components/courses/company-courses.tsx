import { CourseShelf } from "@/components/library/course-shelf";
import { getCompanyPath } from "@/lib/company-paths";
import { getTrainingPath } from "@/lib/lead-paths";
import { PATHS_PATH } from "@/lib/month-paths";
import { getNotes, getProposals, getTrainings, getWritingCost } from "@/lib/my-trainings";
import {
  DOCUMENTS_PATH,
  getChangesPath,
  getCoursePath,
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
import { PageSectionLink } from "@zoonk/learn/_components/page-section-link";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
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
import { CourseField } from "./need/course-field";
import { useToFillWords } from "./to-fill-words";

type Ready<Read extends (...args: never[]) => Promise<unknown>> =
  Extract<Awaited<ReturnType<Read>>, { status: "ready" }> extends { data: infer Data }
    ? Data
    : never;

type Training = Ready<typeof getTrainings>[number];

type ToCheck = {
  description?: string | null;
  end?: string;
  href: string;
  icon: LucideIcon;
  id: string;
  title: string;
};

async function listToCheck(company: string, trainings: readonly Training[]): Promise<ToCheck[]> {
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
            message: "Suggested by {tool}",
            values: { tool: via },
          })
        : t("Suggested by your AI"),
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
      .filter(
        ({ isUnchecked, open, state, writing }) =>
          state === "ready" && open === 0 && isUnchecked && !writing,
      )
      .map(({ id, title }) => ({
        description: t({
          description:
            "[unchecked-course] Nobody compared a course with the documents and rules a company gave for it yet.",
          message: "Not checked yet",
        }),
        href: getDraftPath({ company, trainingId: id }),
        icon: RefreshCwIcon,
        id,
        title,
      })),
    ...trainings
      .filter(({ isOurs, state }) => state === "draft" && !isOurs)
      .map(({ id, lessons, title, writing }) => ({
        description: writing ? t("Getting ready…") : null,
        end: lessons > 0 ? countLessons(lessons) : undefined,
        href: getCoursePath({ company, trainingId: id }),
        icon: BookOpenIcon,
        id,
        title,
      })),
  ];
}

function ToCheckRow({ row: { description, end, href, icon: Icon, title } }: { row: ToCheck }) {
  return (
    <ListRowLink href={href}>
      <ListRowIcon>
        <Icon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
        {description && <ListRowDescription>{description}</ListRowDescription>}
      </ListRowContent>
      <ListRowTrailing>{end}</ListRowTrailing>
    </ListRowLink>
  );
}

function ToFill({ count }: { count: number }) {
  return useToFillWords()(count);
}

async function YourRow({
  href,
  training: { isRequired, keeper, lessons, open, state, title },
}: {
  href: string;
  training: Training;
}) {
  const t = await getExtracted();
  const isWaiting = state === "draft" && open > 0;

  return (
    <ListRowLink href={href}>
      <ListRowIcon>{isRequired ? <ShieldCheckIcon /> : <BookOpenIcon />}</ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {isWaiting && (
          <ListRowDescription>
            <ToFill count={open} />
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing>
        {keeper && <PersonAvatar person={keeper} />}
        {lessons > 0 && t("{count, plural, one {# lesson} other {# lessons}}", { count: lessons })}
      </ListRowTrailing>
    </ListRowLink>
  );
}

export async function CompanyCourses({
  canStart,
  company,
  seesProgress,
}: {
  /** Off once the company closed: nothing new starts there. */
  canStart: boolean;
  company: string;
  /** A course opens on how it goes. For whoever only writes, on its lessons. */
  seesProgress: boolean;
}) {
  const [t, found, cost] = await Promise.all([
    getExtracted(),
    getTrainings(company),
    getWritingCost(company),
  ]);

  if (found.status !== "ready") {
    return null;
  }

  const toCheck = await listToCheck(company, found.data);
  // A law's course of ours is never a draft to read: until it's given, it waits for the company's own part.
  const yours = found.data.filter(
    ({ isOurs, open, state }) => isOurs || (state === "ready" && open === 0),
  );

  return (
    <>
      {canStart && <CourseField company={company} />}
      {toCheck.length > 0 && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description: "Title over courses and changes that wait for somebody to look at them.",
              message: "To check",
            })}
          </PageSectionTitle>
          <ListGroup>
            {toCheck.map((row) => (
              <ToCheckRow key={row.id} row={row} />
            ))}
          </ListGroup>
        </PageSection>
      )}
      <PageSection>
        <PageSectionHeader>
          <PageSectionTitle>
            {t({ description: "Title over the courses a company has.", message: "Your courses" })}
          </PageSectionTitle>
          <PageSectionLink href={getCompanyPath(company, DOCUMENTS_PATH)}>
            {t("Documents")}
          </PageSectionLink>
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
                  message: "New hires",
                })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowLink>
        </ListGroup>
      </PageSection>
      <CourseShelf company={company} cost={cost.status === "ready" ? cost.data : null} />
    </>
  );
}
