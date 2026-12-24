import { useToFillWords } from "@/components/courses/to-fill-words";
import { Day } from "@/components/given/day";
import { getCompanyPath } from "@/lib/company-paths";
import { getTrainingPath } from "@/lib/lead-paths";
import { getRequirementPath } from "@/lib/required-paths";
import { getDraftPath, getProposalPath, getStillRightPath } from "@/lib/training-paths";
import { type Decision } from "@zoonk/core/teams/results/see-home";
import {
  ListGroup,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import {
  BookOpenIcon,
  FlagIcon,
  type LucideIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserPlusIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useSuggestedWords } from "./suggested-words";

type OnHome = { company: string; today: Date };

type Row = {
  description?: string | null;
  end?: React.ReactNode;
  href: string;
  icon: LucideIcon;
  key: string;
  title: string;
};

/** Every row arrives with the work done: a yes, an answer or a look is all that's left. */
function useRow({ company, today }: OnHome): (decision: Decision) => Row {
  const t = useExtracted();
  const suggested = useSuggestedWords();
  const toFill = useToFillWords();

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

    if (decision.kind === "due") {
      return {
        end: (
          <>
            {t({
              description: "At the end of a course's row: people who still have it.",
              message: "{count, number} to go",
              values: { count: decision.toGo },
            })}
            {decision.dueOn >= today && <Day day={decision.dueOn} today={today} />}
          </>
        ),
        href: getTrainingPath(company, decision.id),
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

export function Decisions({
  decisions,
  more,
  ...onHome
}: OnHome & { decisions: readonly Decision[]; more: number }) {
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
          .map(({ description, end, href, icon: Icon, key, title }) => (
            <ListRowLink href={href} key={key}>
              <ListRowIcon>
                <Icon aria-hidden="true" />
              </ListRowIcon>
              <ListRowContent className={description ? "py-2.5" : undefined}>
                <ListRowTitle className="line-clamp-2">{title}</ListRowTitle>
                {description && (
                  <ListRowDescription className="line-clamp-1">{description}</ListRowDescription>
                )}
              </ListRowContent>
              {end && <ListRowTrailing>{end}</ListRowTrailing>}
            </ListRowLink>
          ))}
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
