import { readWords } from "@/lib/read-words";
import { getSeesWords } from "@/lib/sees-words";
import { type LawCard } from "@zoonk/core/requirements/requirement-contract";
import {
  COMPANY_SEES,
  type CompanySees,
  ONLY_PERSON_SEES,
  type OnlyPersonSees,
} from "@zoonk/core/teams/what-company-sees";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import {
  AwardIcon,
  BookOpenIcon,
  CalendarCheckIcon,
  CalendarOffIcon,
  CircleCheckBigIcon,
  CircleUserRoundIcon,
  ClockIcon,
  MailIcon,
  MessageCircleQuestionIcon,
  MessagesSquareIcon,
  ScaleIcon,
  TargetIcon,
  UsersIcon,
} from "lucide-react";

const ICONS: Record<
  CompanySees | OnlyPersonSees,
  React.ComponentType<React.ComponentProps<"svg">>
> = {
  answers: BookOpenIcon,
  askedByLaw: ScaleIcon,
  email: MailIcon,
  excused: CalendarOffIcon,
  face: CircleUserRoundIcon,
  given: CalendarCheckIcon,
  minutes: ClockIcon,
  ownLearning: TargetIcon,
  practice: MessagesSquareIcon,
  proof: AwardIcon,
  questions: MessageCircleQuestionIcon,
  sent: SendIcon,
  teamLevel: UsersIcon,
  tests: CircleCheckBigIcon,
};

function Lines({
  lines,
}: {
  /** `theirs` is what's there of this person, where that's one thing. */
  lines: readonly { id: CompanySees | OnlyPersonSees; theirs?: string; words: string }[];
}) {
  return (
    <ListGroup as="ul">
      {lines.map(({ id, theirs, words }) => {
        const LineIcon = ICONS[id];

        return (
          <li key={id}>
            <ListRow>
              <ListRowIcon>
                <LineIcon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{words}</ListRowTitle>
                {theirs && <ListRowDescription>{theirs}</ListRowDescription>}
              </ListRowContent>
            </ListRow>
          </li>
        );
      })}
    </ListGroup>
  );
}

/**
 * Both sides, drawn from the list that decides what the company's pages can show at all. What stays with the person
 * comes first and stands out: it's what somebody new worries about.
 */
export async function WhatTheySee({
  askedByLaw,
  companyName,
  line,
}: {
  /** What the company said of whoever reads this. */
  askedByLaw?: readonly LawCard["name"][];
  companyName: string;
  line: string | null;
}) {
  const locale = await getAppLocale();
  const words = await getSeesWords({ companyName, locale });
  const said = askedByLaw?.map((name) => readWords(name, locale)).join(", ");

  return (
    <>
      {line && <p className="max-w-prose whitespace-pre-line">{line}</p>}
      <div className="grid items-start gap-10 lg:grid-cols-2">
        <section className="bg-muted flex flex-col gap-3 rounded-2xl px-5 pt-5 pb-2">
          <h2 className="text-xl font-semibold tracking-[-0.02em]">{words.onlyYouTitle}</h2>
          <Lines lines={ONLY_PERSON_SEES.map((id) => ({ id, words: words.onlyYou[id] }))} />
        </section>
        <PageSection className="lg:pt-5">
          <PageSectionTitle>{words.theyTitle}</PageSectionTitle>
          <Lines
            lines={COMPANY_SEES.map((id) => ({
              id,
              ...(id === "askedByLaw" && { theirs: said }),
              words: words.they[id],
            }))}
          />
        </PageSection>
      </div>
    </>
  );
}
