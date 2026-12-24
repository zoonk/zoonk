import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { CompanySituations } from "@/components/practice/company-situations";
import { DueDay } from "@/components/practice/due-day";
import { HardForTeams } from "@/components/practice/hard-for-teams";
import { MakeBox, OwnBox } from "@/components/practice/own-box";
import { GoalMark } from "@/components/practice/practice-parts";
import { TeamPractice } from "@/components/practice/team-practice";
import { WaysToPractice } from "@/components/practice/ways-to-practice";
import { getCompanyPath } from "@/lib/company-paths";
import { getShownPath } from "@/lib/lead-paths";
import { getMyPlace } from "@/lib/my-company";
import { getMyPractices, getMyShown, getShownToMe } from "@/lib/my-practice";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLeading,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { LockIcon, MessageCircleIcon, MessagesSquareIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice">;
type Found = Extract<Awaited<ReturnType<typeof getMyPractices>>, { status: "ready" }>["data"];

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();

  return {
    title: t({
      description: "The page of calls and chats somebody practices before the real ones.",
      message: "Practice",
    }),
  };
}

async function Given({ company, given }: { company: string; given: Found["given"] }) {
  const t = await getExtracted();
  const givers = Map.groupBy(given, ({ givenBy }) => givenBy);

  return [...givers].map(([giver, practices]) => (
    <PageSection key={giver ?? ""}>
      <PageSectionTitle>
        {giver
          ? t({
              description:
                "Title over a practice somebody was given. {name} is the colleague who gave it.",
              message: "From {name}",
              values: { name: giver },
            })
          : t("For you")}
      </PageSectionTitle>
      <ListGroup>
        {practices.map(({ dueOn, person, situationId, title, workId }) => (
          <ListRowLink
            end={
              <ListRowTrailing>
                {dueOn && <DueDay isoDate={getIsoDay({ now: dueOn, timeZone: "UTC" })} />}
                <RowChevron />
              </ListRowTrailing>
            }
            href={getCompanyPath(company, `/practice/${situationId}?work=${workId}`)}
            key={workId}
          >
            <ListRowLeading>
              <PersonAvatar person={person} />
            </ListRowLeading>
            <ListRowContent>
              <ListRowTitle>{title}</ListRowTitle>
              <ListRowDescription>{person.name}</ListRowDescription>
            </ListRowContent>
          </ListRowLink>
        ))}
      </ListGroup>
    </PageSection>
  ));
}

/** Theirs alone: no list of the company's has them. */
async function OwnRuns({ company, mine }: { company: string; mine: Found["mine"] }) {
  const t = await getExtracted();

  return (
    mine.length > 0 && (
      <PageSection>
        <PageSectionTitle>{t("Only yours")}</PageSectionTitle>
        <ListGroup>
          {mine.map(({ runId, title }) => (
            <ListRowLink href={getCompanyPath(company, `/practice/run/${runId}`)} key={runId}>
              <ListRowIcon>
                <LockIcon />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{title}</ListRowTitle>
              </ListRowContent>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

type ShownRow = { answered: boolean; href: string; id: string; name: string; title: string };

async function ShownRows({ rows, title }: { rows: ShownRow[]; title: string }) {
  const t = await getExtracted();

  return (
    rows.length > 0 && (
      <PageSection>
        <PageSectionTitle>{title}</PageSectionTitle>
        <ListGroup>
          {rows.map((row) => (
            <ListRowLink
              end={
                <ListRowTrailing>
                  {row.answered &&
                    t({
                      description:
                        "Beside a practice somebody showed: the colleague who saw it wrote back.",
                      message: "Answered",
                    })}
                  <RowChevron />
                </ListRowTrailing>
              }
              href={row.href}
              key={row.id}
            >
              <ListRowLeading>
                <PersonAvatar person={row} />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{row.title}</ListRowTitle>
                <ListRowDescription>{row.name}</ListRowDescription>
              </ListRowContent>
            </ListRowLink>
          ))}
        </ListGroup>
      </PageSection>
    )
  );
}

/** What this person is showing, and what others chose to show them. */
async function Shown({ company }: { company: string }) {
  const [t, mine, toMe] = await Promise.all([
    getExtracted(),
    getMyShown(company),
    getShownToMe(company),
  ]);

  const shownToMe = toMe.status === "ready" ? toMe.data.shown : [];
  const shownByMe = mine.status === "ready" ? mine.data.shown : [];

  return (
    <>
      <ShownRows
        rows={shownToMe.map(({ by, id, isAnswered, title }) => ({
          answered: isAnswered,
          href: getShownPath({ company, shownId: id }),
          id,
          name: by,
          title,
        }))}
        title={t({
          description: "Title over practices colleagues picked to show the reader.",
          message: "Shown to you",
        })}
      />
      <ShownRows
        rows={shownByMe.map(({ answer, id, to, words }) => ({
          answered: answer !== null,
          href: getCompanyPath(company, `/practice/shown/${id}`),
          id,
          name: to,
          title: words.title,
        }))}
        title={t({
          description: "Title over the reader's own practices that a colleague can read now.",
          message: "You’re showing",
        })}
      />
    </>
  );
}

async function Practices({ params }: Pick<Props, "params">) {
  const [t, company] = await Promise.all([
    getExtracted(),
    getMyPlace({ params, place: "practice" }),
  ]);

  // Whoever writes them finds the same ones in the company's own list.
  const runsCompany = company.role === "runs" || company.role === "owns";
  const writes = company.role !== "learns";
  const found = await getMyPractices(company.address);

  const { canChat, given, mine, open } =
    found.status === "ready" ? found.data : { canChat: false, given: [], mine: [], open: [] };

  return (
    <>
      {canChat && writes && <MakeBox company={company.address} />}
      {canChat && !writes && <OwnBox company={company.address} />}
      {given.length === 0 && open.length === 0 && company.role === "learns" && (
        <EmptyPlace icon={MessagesSquareIcon} title={t("Nothing to practice yet")} />
      )}
      <Given company={company.address} given={given} />
      {open.length > 0 && !writes && (
        <PageSection>
          <PageSectionTitle>
            {t({
              description:
                "Title over conversations anybody at the company can practice without being given them.",
              message: "Whenever you like",
            })}
          </PageSectionTitle>
          <ListGroup>
            {open.map(({ id, isDone, title }) => (
              <ListRowLink
                end={
                  <ListRowTrailing>
                    <GoalMark
                      isDone={isDone}
                      label={
                        isDone
                          ? t({
                              description: "Beside a conversation the reader practiced already.",
                              message: "Practiced",
                            })
                          : t("Not yet")
                      }
                    />
                  </ListRowTrailing>
                }
                href={getCompanyPath(company.address, `/practice/${id}`)}
                key={id}
              >
                <ListRowIcon>
                  <MessageCircleIcon />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{title}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      <WaysToPractice company={company.address} hasOwn={canChat && writes} />
      {company.leads && !runsCompany && <TeamPractice company={company.address} />}
      {company.leads && !runsCompany && (
        <HardForTeams company={company.address} mayWrite={writes} />
      )}
      <OwnRuns company={company.address} mine={mine} />
      <Shown company={company.address} />
      {writes && <CompanySituations company={company.address} />}
      {runsCompany && <HardForTeams company={company.address} mayWrite />}
    </>
  );
}

function PracticesSkeleton() {
  return (
    <div className="flex flex-col gap-5">
      {["w-2/5", "w-3/5", "w-1/2"].map((width) => (
        <Skeleton className={`h-5 ${width}`} key={width} />
      ))}
    </div>
  );
}

export default async function PracticePage({ params }: Props) {
  const t = await getExtracted();

  return (
    <CompanyRootPage
      title={t({
        description: "The page of calls and chats somebody practices before the real ones.",
        message: "Practice",
      })}
    >
      <Suspense fallback={<PracticesSkeleton />}>
        <Practices params={params} />
      </Suspense>
    </CompanyRootPage>
  );
}
