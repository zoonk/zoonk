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
import { FileTextIcon, type LucideIcon, ShieldCheckIcon, UsersIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";

type Job = { action: string; href: string; icon: LucideIcon; label: string };

/** One thing to do now and the rest for later, until nothing's left and the page is the ordinary Today. */
export async function FirstDay({ facts, schoolId }: { facts: FirstDayFacts; schoolId: string }) {
  const t = await getExtracted();

  const jobs: Job[] = [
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
    facts.needsAgreement && {
      action: t({
        description: "Opens the agreement on how a school's student records are kept.",
        message: "Read it",
      }),
      href: getSetupPath(schoolId, "agreement"),
      icon: ShieldCheckIcon,
      label: t("Say who answers for your students’ records"),
    },
  ].filter((job) => job !== false);

  const [first, ...later] = jobs;

  if (!first) {
    return null;
  }

  const { action, href, icon: Icon, label } = first;

  return (
    <div className="flex flex-col gap-10">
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
    </div>
  );
}
