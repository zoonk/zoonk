import { getSeesWords } from "@/lib/notice-words";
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
  CircleCheckBigIcon,
  ClockIcon,
  EyeIcon,
  LockIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  MessagesSquareIcon,
  TargetIcon,
  UsersIcon,
} from "lucide-react";

const ICONS: Record<
  CompanySees | OnlyPersonSees,
  React.ComponentType<React.ComponentProps<"svg">>
> = {
  answers: BookOpenIcon,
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

function Side({
  icon: Icon,
  lines,
  title,
}: {
  icon: LucideIcon;
  lines: readonly { id: CompanySees | OnlyPersonSees; words: string }[];
  title: string;
}) {
  return (
    <PageSection>
      <PageSectionTitle>
        <span className="flex items-center gap-2.5">
          <Icon aria-hidden="true" className="size-4" />
          {title}
        </span>
      </PageSectionTitle>
      <ListGroup as="ul">
        {lines.map(({ id, words }) => {
          const LineIcon = ICONS[id];

          return (
            <li key={id}>
              <ListRow>
                <ListRowIcon>
                  <LineIcon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{words}</ListRowTitle>
                </ListRowContent>
              </ListRow>
            </li>
          );
        })}
      </ListGroup>
    </PageSection>
  );
}

/** Both sides, drawn from the list that decides what the company's pages can show at all. */
export async function WhatTheySee({ line }: { line: string | null }) {
  const words = await getSeesWords(await getAppLocale());

  return (
    <>
      {line && <p className="max-w-prose whitespace-pre-line">{line}</p>}
      <div className="grid gap-10 lg:grid-cols-2">
        <Side
          icon={EyeIcon}
          lines={COMPANY_SEES.map((id) => ({ id, words: words.they[id] }))}
          title={words.theyTitle}
        />
        <Side
          icon={LockIcon}
          lines={ONLY_PERSON_SEES.map((id) => ({ id, words: words.onlyYou[id] }))}
          title={words.onlyYouTitle}
        />
      </div>
    </>
  );
}
