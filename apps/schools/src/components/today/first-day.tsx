import { getSetupPath } from "@/lib/setup-paths";
import { type FirstDay as FirstDayFacts } from "@zoonk/core/schools/schools/first-day";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { SURFACE_CLASS } from "@zoonk/learn/_components/surface";
import { LearnLink } from "@zoonk/learn/learn-link";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import {
  ClockIcon,
  FileTextIcon,
  HeartHandshakeIcon,
  type LucideIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UsersIcon,
} from "lucide-react";
import { getExtracted } from "next-intl/server";

type Job = { action: string; href: string; icon: LucideIcon; label: string };

function NextJob({ action, href, icon: Icon, label }: Job) {
  return (
    <div
      className={cn(
        SURFACE_CLASS,
        "flex flex-col gap-6 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-7",
      )}
    >
      <div className="flex items-center gap-4">
        <Icon aria-hidden="true" className="size-6 shrink-0" />
        <h2 className="text-section">{label}</h2>
      </div>
      <LearnLink className={buttonVariants({ size: "lg" })} href={href}>
        {action}
      </LearnLink>
    </div>
  );
}

export function hasFirstDay(facts: FirstDayFacts): boolean {
  return (
    facts.hasNoPlan ||
    facts.needsHelperFor !== null ||
    !facts.hasYear ||
    facts.students === 0 ||
    facts.needsRest ||
    facts.needsAgreement ||
    facts.isChecking
  );
}

/** One thing to do now and the rest for later, until nothing's left and the page is the ordinary Today. */
export async function FirstDay({
  facts,
  paysFor,
  schoolId,
}: {
  facts: FirstDayFacts;
  /** Whether this person handles the school's money. */
  paysFor: boolean;
  schoolId: string;
}) {
  const t = await getExtracted();

  const jobs: Job[] = [
    facts.needsHelperFor !== null && {
      action: t("Pick someone"),
      href: "/settings/talk",
      icon: HeartHandshakeIcon,
      label: t({
        description:
          "To whoever runs a school. {name} was one of the adults students can ask to talk to, and doesn't work there anymore.",
        message: "Who can students ask for instead of {name}?",
        values: { name: facts.needsHelperFor },
      }),
    },
    !facts.hasYear && {
      action: t({ description: "Opens the first step of setting a school up.", message: "Start" }),
      href: getSetupPath(schoolId),
      icon: FileTextIcon,
      label: t("Check how your school works"),
    },
    facts.students === 0 && {
      action: t({
        description: "Opens the page where a school's list of people is brought in.",
        message: "Bring a list",
      }),
      href: getSetupPath(schoolId, "people"),
      icon: UsersIcon,
      label: t("Bring your people"),
    },
    facts.needsRest && {
      action: t({
        description: "Opens the page where a school's list of people is brought in.",
        message: "Bring a list",
      }),
      href: getSetupPath(schoolId, "people"),
      icon: UsersIcon,
      label: t("Your school is confirmed. Bring your whole list."),
    },
    facts.needsAgreement && {
      action: t({
        description: "Opens the agreement on how a school's student records are kept.",
        message: "Read it",
      }),
      href: getSetupPath(schoolId, "agreement"),
      icon: ShieldCheckIcon,
      label: t("Say who answers for your students’ records"),
    },
    facts.hasNoPlan &&
      paysFor && {
        action: t({ description: "Opens the page where a school's trial starts.", message: "See" }),
        href: "/settings/contract",
        icon: SparklesIcon,
        label: t("Try everything for 60 days"),
      },
  ].filter((job) => job !== false);

  const canWait = facts.isSolo && facts.hasYear && facts.students > 0;
  const first = canWait ? undefined : jobs[0];
  const later = canWait ? jobs : jobs.slice(1);

  return (
    <div className="flex flex-col gap-10">
      {first && <NextJob {...first} />}
      {later.length > 0 && (
        <PageSection>
          <PageSectionTitle>{t("When you’re ready")}</PageSectionTitle>
          <ListGroup>
            {later.map((job) => (
              <ListRowLink href={job.href} key={job.href}>
                <ListRowIcon>
                  <job.icon aria-hidden="true" />
                </ListRowIcon>
                <ListRowContent>
                  <ListRowTitle>{job.label}</ListRowTitle>
                </ListRowContent>
              </ListRowLink>
            ))}
          </ListGroup>
        </PageSection>
      )}
      {facts.isChecking && (
        <p className="text-muted-foreground flex items-center gap-3 text-sm">
          <ClockIcon aria-hidden="true" className="size-4 shrink-0" />
          {t("We’re checking with your school. Until then it keeps first names only.")}
        </p>
      )}
    </div>
  );
}
