import { useToFillWords } from "@/components/courses/to-fill-words";
import { ByDay, DAY_UNDER_CLASS } from "@/components/given/day";
import { useNames } from "@/components/people/use-names";
import { useOtherLanguageWords } from "@/components/required/use-other-language-words";
import { ItemAction } from "@/components/today/today-list";
import { getCompanyPath } from "@/lib/company-paths";
import { getTrainingPath } from "@/lib/lead-paths";
import {
  OTHER_LANGUAGES_ID,
  getClassPath,
  getRequiredPath,
  getRequirementPath,
} from "@/lib/required-paths";
import { getDraftPath, getProposalPath, getStillRightPath } from "@/lib/training-paths";
import { type Decision } from "@zoonk/core/teams/results/see-home";
import { type TodayItem } from "@zoonk/core/teams/today/see-today";
import {
  ListGroup,
  ListRowBody,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowLinkWithAction,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { latest } from "@zoonk/utils/calendar-day";
import {
  BookOpenIcon,
  FileSignatureIcon,
  FlagIcon,
  LanguagesIcon,
  type LucideIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserPlusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useSuggestedWords } from "./suggested-words";

type OnHome = { company: string; today: Date };

/** What somebody has to do of a course themselves, by its id. */
export type OwnParts = ReadonlyMap<string | null, TodayItem>;

type Row = {
  description?: string | null;
  end?: React.ReactNode;
  href: string;
  icon: LucideIcon;
  key: string;
  title: string;
};

function useRow({ company, today }: OnHome): (decision: Decision) => Row {
  const t = useExtracted();
  const suggested = useSuggestedWords();
  const toFill = useToFillWords();
  const toNames = useNames();
  const { what: whatIn, who } = useOtherLanguageWords();

  return (decision) => {
    if (decision.kind === "join") {
      return {
        description: decision.names.join(", "),
        href: getCompanyPath(company, "/people/waiting"),
        icon: UserPlusIcon,
        key: "join",
        title: t("{count, plural, one {# person asked to join} other {# people asked to join}}", {
          count: decision.names.length,
        }),
      };
    }

    if (decision.kind === "proposals") {
      const { count, one, via } = decision;

      return {
        description: one?.title,
        href: one
          ? getProposalPath({ company, proposalId: one.id })
          : getCompanyPath(company, "/courses"),
        icon: SparklesIcon,
        key: "proposals",
        title: suggested({ count, kind: one?.kind ?? null, via }),
      };
    }

    if (decision.kind === "draft") {
      return {
        description: t({
          description: "Under a course nobody said yes to yet.",
          message: "Ready to read",
        }),
        href: getDraftPath({ company, trainingId: decision.id }),
        icon: BookOpenIcon,
        key: decision.id,
        title: decision.title,
      };
    }

    if (decision.kind === "yourPart") {
      return {
        description: toFill(decision.left),
        href: getRequirementPath(company, decision.id),
        icon: ShieldCheckIcon,
        key: decision.id,
        title: decision.title,
      };
    }

    if (decision.kind === "otherLanguage") {
      const { gap, id } = decision;

      return {
        description: whatIn(gap),
        href: `${getRequirementPath(company, id)}#${OTHER_LANGUAGES_ID}`,
        icon: LanguagesIcon,
        key: `language:${id}`,
        title: gap.readers.map((reader) => who(reader)).join(" · "),
      };
    }

    if (decision.kind === "stillRight") {
      return {
        description: t({
          description: "Under a course: asks whether what it teaches is still true.",
          message: "Is it still right?",
        }),
        href: getStillRightPath({ company, trainingId: decision.id }),
        icon: RefreshCwIcon,
        key: decision.id,
        title: decision.title,
      };
    }

    if (decision.kind === "signatures") {
      const { count, trainings } = decision;
      const [only, ...others] = trainings;

      return {
        description: toNames(trainings.map(({ title }) => title)),
        href:
          only && others.length === 0
            ? getRequirementPath(company, only.id)
            : getRequiredPath(company),
        icon: FileSignatureIcon,
        key: "signatures",
        title: t({
          description:
            "On the first page of whoever runs training: people who took it and whose signature isn't there yet, on a screen or on paper.",
          message: "{count, plural, one {# signature missing} other {# signatures missing}}",
          values: { count },
        }),
      };
    }

    if (decision.kind === "due") {
      return {
        description: t({
          description: "Under a course: how many people still have it.",
          message: "{count, plural, one {# person to go} other {# people to go}}",
          values: { count: decision.toGo },
        }),
        end: <ByDay day={decision.dueOn} today={today} />,
        href: decision.isInPerson
          ? getClassPath({ by: latest(decision.dueOn, today), company, trainingId: decision.id })
          : getTrainingPath(company, decision.id),
        icon: ShieldCheckIcon,
        key: decision.id,
        title: decision.title,
      };
    }

    return {
      description: decision.title,
      href: getCompanyPath(company, `/courses/notes/${decision.id}`),
      icon: FlagIcon,
      key: decision.id,
      title: decision.words,
    };
  };
}

function DecisionRow({
  description,
  end,
  hasAction,
  icon: Icon,
  title,
}: Pick<Row, "description" | "end" | "icon" | "title"> & { hasAction: boolean }) {
  return (
    <>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowBody className={DAY_UNDER_CLASS}>
        <ListRowContent>
          <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
          {description && (
            <ListRowDescription className="line-clamp-1">{description}</ListRowDescription>
          )}
        </ListRowContent>
        {end && <ListRowTrailing className={hasAction ? "me-2" : undefined}>{end}</ListRowTrailing>}
      </ListRowBody>
    </>
  );
}

export function Decisions({
  decisions,
  more,
  own,
  ...onHome
}: OnHome & { decisions: readonly Decision[]; more: number; own: OwnParts }) {
  const t = useExtracted();
  const toRow = useRow(onHome);

  return (
    <PageSection>
      <PageSectionTitle>
        {t({
          description: "Title over what waits for somebody: a yes, an answer or a look.",
          message: "Waiting for you",
        })}
      </PageSectionTitle>
      <ListGroup>
        {decisions
          .map((decision) => toRow(decision))
          .map(({ description, end, href, icon: Icon, key, title }) => {
            const mine = own.get(key);

            const row = (
              <DecisionRow
                description={description}
                end={end}
                hasAction={mine !== undefined}
                icon={Icon}
                title={title}
              />
            );

            return mine ? (
              <ListRowLinkWithAction
                action={<ItemAction company={onHome.company} item={mine} size="sm" />}
                href={href}
                key={href}
              >
                {row}
              </ListRowLinkWithAction>
            ) : (
              <ListRowLink href={href} key={href}>
                {row}
              </ListRowLink>
            );
          })}
      </ListGroup>
      {more > 0 && (
        <p className="text-muted-foreground text-sm">
          {t({
            description: "Under a short list of things to decide: how many it leaves out.",
            message: "{count, number} more after these",
            values: { count: more },
          })}
        </p>
      )}
    </PageSection>
  );
}
