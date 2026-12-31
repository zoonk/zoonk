import { hasCurriculumToPick } from "@/components/grading/read-grading";
import { getClassKeysPath, getClassPath, getTimetablePath } from "@/lib/school-paths";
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
  IdCardIcon,
  KeyRoundIcon,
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
      {/* oxlint-disable-next-line zoonk/main-action-in-bar -- One card of the page. */}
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
    facts.needsCurriculum ||
    facts.students === 0 ||
    facts.needsRest ||
    facts.needsAgreement ||
    facts.needsHelpers ||
    facts.needsHours ||
    facts.needsTeam ||
    facts.studentLogins !== null ||
    facts.isChecking
  );
}

/**
 * What lets a school with its students in it work every day, in the order that lets people in: its team, when each
 * class is, and somebody to answer a student, which no student logs in before.
 */
async function listTeamJobs({
  facts: { isSolo, needsCurriculum, needsHelpers, needsHours, needsTeam, onlyClassId, students },
  schoolId,
}: {
  facts: FirstDayFacts;
  schoolId: string;
}): Promise<Job[]> {
  const t = await getExtracted();

  if (students === 0) {
    return [];
  }

  const open = t({ description: "[open-action] Opens what waits for someone.", message: "Open" });
  const canPick = needsCurriculum && (await hasCurriculumToPick(schoolId));
  // Somebody else's class also needs to know who teaches it, which its own page asks.
  const getHoursPath = isSolo ? getTimetablePath : getClassPath;

  return [
    needsTeam && {
      action: t({
        description: "Opens the page that lets staff and families in.",
        message: "Invite",
      }),
      href: "/people?show=staff&invite=1",
      icon: UserPlusIcon,
      label: t("Invite your teachers"),
    },
    needsHours && {
      action: open,
      href: onlyClassId ? getHoursPath(onlyClassId) : "/classes",
      icon: CalendarClockIcon,
      label: isSolo
        ? t("Say when your classes meet")
        : t("Say when your classes meet, and who teaches them"),
    },
    needsHelpers && {
      action: t("Pick them"),
      href: "/settings/talk",
      icon: HeartHandshakeIcon,
      label: t("Pick two people students can ask for. Students log in only after that."),
    },
    needsCurriculum && {
      action: open,
      href: canPick ? "/settings/grading/curriculum" : "/settings/grading/bring",
      icon: BookOpenIcon,
      label: canPick
        ? t("Pick the curriculum your lessons follow")
        : t("Bring your own curriculum"),
    },
  ].filter((job) => job !== false);
}

/** What a teacher alone does so their students log in: ask for it, and then print their cards. */
async function getLoginJob({
  facts: { onlyClassId, studentLogins, students },
  schoolId,
}: {
  facts: FirstDayFacts;
  schoolId: string;
}): Promise<Job | false> {
  const t = await getExtracted();
  const action = t({ description: "[open-action] Opens what waits for someone.", message: "Open" });

  if (students === 0) {
    return false;
  }

  return studentLogins === "cards"
    ? {
        action,
        href: onlyClassId ? getClassKeysPath(onlyClassId) : "/classes",
        icon: IdCardIcon,
        label: t("Print their login cards"),
      }
    : {
        action,
        href: getSetupPath(schoolId, "students"),
        icon: KeyRoundIcon,
        label: t("Let your students log in"),
      };
}

/** While a colleague or our team still has to say yes. */
async function LoginsWaiting({
  facts: { studentLogins },
  schoolId,
}: {
  facts: FirstDayFacts;
  schoolId: string;
}) {
  const t = await getExtracted();

  return (
    (studentLogins === "colleague" || studentLogins === "checking") && (
      <LearnLink
        className="text-muted-foreground flex items-center gap-3 text-sm"
        href={getSetupPath(schoolId, "students")}
      >
        <ClockIcon aria-hidden="true" className="size-4 shrink-0" />
        {studentLogins === "colleague"
          ? t("Your students can log in once your colleague answers and we check.")
          : t("We’re checking. Your students can log in once it’s done.")}
      </LearnLink>
    )
  );
}

/** One thing to do now and the rest for later, until nothing's left and the page is the ordinary Today. */
export async function FirstDay({
  facts,
  isBusy,
  schoolId,
}: {
  facts: FirstDayFacts;
  /** Their day, or somebody who waits, already has the page's one button. */
  isBusy: boolean;
  schoolId: string;
}) {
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

  const logins = await getLoginJob({ facts, schoolId });

  const jobs: Job[] = [
    facts.studentLogins === "cards" && logins,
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
    ...(await listTeamJobs({ facts, schoolId })),
    facts.studentLogins === "ask" && logins,
    facts.needsAgreement && {
      action: t({ description: "[open-action] Opens what waits for someone.", message: "Open" }),
      href: getSetupPath(schoolId, "agreement"),
      icon: ShieldCheckIcon,
      label: t("Confirm your school. Students log in only after that."),
    },
  ].filter((job) => job !== false);

  // Without a year or a student there's no day yet, and nothing comes before those.
  const canWait = facts.hasYear && facts.students > 0 && (isBusy || facts.isYearOver);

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
      <LoginsWaiting facts={facts} schoolId={schoolId} />
      {facts.isChecking && (
        <p className="text-muted-foreground flex items-center gap-3 text-sm">
          <ClockIcon aria-hidden="true" className="size-4 shrink-0" />
          {t(
            "We’re checking with your school. Until then it keeps first names only, and students can’t log in.",
          )}
        </p>
      )}
    </div>
  );
}
