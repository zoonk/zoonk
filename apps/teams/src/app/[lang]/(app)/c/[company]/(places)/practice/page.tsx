import { CompanyRootPage } from "@/components/app/company-page";
import { EmptyPlace } from "@/components/app/empty-place";
import { PRACTICE_CARD_ROWS_CLASS, PracticeCards } from "@/components/look/practice-card";
import { GivenCover } from "@/components/practice/given-cover";
import { ReadyField } from "@/components/practice/ready-field";
import { ShownRows } from "@/components/practice/shown-rows";
import { CompanyCards, MyCards, OwnCards } from "@/components/practice/wall";
import { getMyPlace } from "@/lib/my-company";
import { getMyPractices, getSituations, getTeamPractice } from "@/lib/my-practice";
import { leadsPeople } from "@/lib/places";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { MicIcon } from "lucide-react";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";

type Props = PageProps<"/[lang]/c/[company]/practice">;

async function getTitle(): Promise<string> {
  const t = await getExtracted();

  return t({
    description: "[noun] The page of calls and chats somebody practices before the real ones.",
    message: "Practice",
  });
}

export async function generateMetadata(): Promise<Metadata> {
  return { title: await getTitle() };
}

/** The company's own list, for whoever writes it. */
async function findSituations(company: string, writes: boolean) {
  const found = writes ? await getSituations(company) : null;
  return found?.status === "ready" ? found.data : null;
}

/** How many of theirs tried each, for whoever leads people. */
async function findTeam(company: string, leads: boolean) {
  const found = leads ? await getTeamPractice(company) : null;
  return found?.status === "ready" ? found.data.situations : [];
}

const NOTHING = { canChat: false, given: [], mine: [], open: [], today: null };

async function Practices({ params }: Pick<Props, "params">) {
  const [t, title, mine] = await Promise.all([
    getExtracted(),
    getTitle(),
    getMyPlace({ params, place: "practice" }),
  ]);

  const company = mine.address;

  const [found, situations, team] = await Promise.all([
    getMyPractices(company),
    findSituations(company, mine.role !== "learns"),
    findTeam(company, leadsPeople(mine)),
  ]);

  const {
    canChat,
    given,
    mine: own,
    open,
    today,
  } = found.status === "ready" ? found.data : NOTHING;

  const [first, ...rest] = given;

  const isEmpty = !first && !situations && !canChat && open.length + own.length + team.length === 0;

  return (
    <CompanyRootPage hasTitle={!first || situations !== null} title={title}>
      {situations && canChat && <ReadyField company={company} />}
      {first && today && <GivenCover company={company} given={first} today={today} />}
      {isEmpty ? (
        <EmptyPlace icon={MicIcon} title={t("Nothing to practice yet")} />
      ) : (
        <PracticeCards>
          <MyCards
            company={company}
            given={rest}
            open={situations ? [] : open}
            team={situations ? [] : team}
          />
          {situations && <CompanyCards company={company} team={team} {...situations} />}
          <OwnCards canChat={canChat} company={company} mine={own} />
        </PracticeCards>
      )}
      <ShownRows company={company} />
    </CompanyRootPage>
  );
}

const CARDS = 8;

async function PracticesSkeleton() {
  return (
    <CompanyRootPage title={await getTitle()}>
      <PracticeCards aria-hidden="true">
        {Array.from({ length: CARDS }, (_, index) => (
          <li className={PRACTICE_CARD_ROWS_CLASS} key={index}>
            <Skeleton className="min-h-26 flex-1 rounded-xl @xl/practice:row-span-3 @xl/practice:min-h-64" />
          </li>
        ))}
      </PracticeCards>
    </CompanyRootPage>
  );
}

export default function PracticePage({ params }: Props) {
  return (
    <Suspense fallback={<PracticesSkeleton />}>
      <Practices params={params} />
    </Suspense>
  );
}
