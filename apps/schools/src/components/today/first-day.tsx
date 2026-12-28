import { getClassPlanPath } from "@/lib/school-paths";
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
  BookOpenIcon,
  CalendarClockIcon,
  CalendarPlusIcon,
  ClockIcon,
  FileTextIcon,
  HeartHandshakeIcon,
  type LucideIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserPlusIcon,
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
    facts.needsPlan !== null ||
    !facts.hasYear ||
    facts.isYearOver ||
    facts.classToPlan !== null ||
    facts.needsCurriculum ||
    facts.students === 0 ||
    facts.needsRest ||
    facts.needsAgreement ||
    facts.needsHelpers ||
    facts.needsHours ||
    facts.needsTeam ||
    facts.isChecking
  );
}

/** What lets a school with its students in it work every day: a team, hours, and somebody to answer a student. */
async function listTeamJobs({
  classToPlan,
  needsCurriculum,
  needsHelpers,
  needsHours,
  needsTeam,
  students,
}: FirstDayFacts): Promise<Job[]> {
  const t = await getExtracted();

  if (students === 0) {
    return [];
  }

  return [
    classToPlan !== null && {
      action: t({
        description: "Opens what a class could learn next, to pick its first topic from.",
        message: "Pick a topic",
      }),
      href: getClassPlanPath(classToPlan),
      icon: BookOpenIcon,
      label: t("Get your first lesson ready"),
    },
    needsCurriculum && {
      action: t({ description: "[open-action] Opens what waits for someone.", message: "Open" }),
      href: "/settings/grading/curriculum",
      icon: BookOpenIcon,
      label: t("Pick the curriculum your lessons follow"),
    },
    needsTeam && {
      action: t({
        description: "Opens the page that lets staff and families in.",
        message: "Invite",
      }),
      href: "/people/invite",
      icon: UserPlusIcon,
      label: t("Invite your staff"),
    },
    needsHours && {
      action: t({ description: "[open-action] Opens what waits for someone.", message: "Open" }),
      href: "/classes",
      icon: CalendarClockIcon,
      label: t("Say when your classes meet, and who teaches them"),
    },
    needsHelpers && {
      action: t("Pick them"),
      href: "/settings/talk",
      icon: HeartHandshakeIcon,
      label: t("Say who answers when a student asks for someone. Then students can log in."),
    },
  ].filter((job) => job !== false);
}

/** One thing to do now and the rest for later, until nothing's left and the page is the ordinary Today. */
export async function FirstDay({ facts, schoolId }: { facts: FirstDayFacts; schoolId: string }) {
  const t = await getExtracted();

  if (facts.needsPlan) {
    return (
      <NextJob
        action={t({
          description: "Opens the page where a school picks its plan.",
          message: "Pick a plan",
        })}
        href="/settings/contract"
        icon={SparklesIcon}
        label={
          {
            plan: t("Your plan ended. Everything is still here."),
            trial: t("Your trial ended. Everything is still here."),
            tried: t("You already tried Zoonk. Pick a plan to start."),
          }[facts.needsPlan]
        }
      />
    );
  }

  const jobs: Job[] = [
    !facts.hasYear && {
      action: t({
        description: "[start-button] Opens the first step of setting a school up.",
        message: "Start",
      }),
      href: getSetupPath(schoolId),
      icon: FileTextIcon,
      label: t("Check how your school works"),
    },
    facts.isYearOver && {
      action: t({ description: "[open-action] Opens what waits for someone.", message: "Open" }),
      href: "/settings/year",
      icon: CalendarPlusIcon,
      label: t("Get the next school year ready"),
    },
    facts.students === 0 &&
      !facts.isYearOver && {
        action: t({
          description: "Opens the page where a school's list of people is brought in.",
          message: "Bring a list",
        }),
        href: getSetupPath(schoolId, "people"),
        icon: UsersIcon,
        label: t("Bring your students"),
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
    ...(await listTeamJobs(facts)),
    facts.needsAgreement && {
      action: t({ description: "[open-action] Opens what waits for someone.", message: "Open" }),
      href: getSetupPath(schoolId, "agreement"),
      icon: ShieldCheckIcon,
      label: t("Say who answers for your students’ records"),
    },
  ].filter((job) => job !== false);

  // A school that ran for a year has its own day first, such as a family that waits.
  const canWait =
    facts.classToPlan === null &&
    !facts.needsCurriculum &&
    facts.hasYear &&
    facts.students > 0 &&
    (facts.isSolo || facts.isYearOver);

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
