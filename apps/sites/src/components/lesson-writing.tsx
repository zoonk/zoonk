import { getPageProgress } from "@/lib/page-progress";
import { getMainLanguage, toCompany } from "@/lib/site";
import { type LiveSite } from "@zoonk/core/brands/sites/get-site";
import { getRequestInstant } from "@zoonk/core/learner/facts/request-instant";
import { StepScreen } from "@zoonk/ui/patterns/company-page/step-screen";
import { getExtracted } from "next-intl/server";
import { LessonWait } from "./lesson-wait";
import { SetupBack } from "./setup/setup-back";
import { WritingProgress } from "./setup/writing-progress";

/** From its name to its last screen, three first lessons took 125 to 155 seconds (24 Dec 2026). */
const USUAL_SECONDS = 140;

/** A course's first lesson while it's written, for whoever pressed Start before it was. */
export async function LessonWriting({
  backHref,
  name,
  site,
  startedAt,
}: {
  backHref: string;
  /** The lesson's. */
  name: string;
  site: LiveSite;
  startedAt: Date | null;
}) {
  const [t, now, progress] = await Promise.all([
    getExtracted(),
    getRequestInstant(),
    getPageProgress({ language: getMainLanguage(site), site }),
  ]);

  return (
    <StepScreen
      aria-busy
      mark={<SetupBack to={backHref} />}
      title={t({
        description:
          "Title while the first lesson of a company's new academy is written, over its name and the time left.",
        message: "Writing your first lesson",
      })}
    >
      <WritingProgress
        company={toCompany(site)}
        now={now}
        startedAt={startedAt?.toISOString() ?? null}
        usualSeconds={USUAL_SECONDS}
      >
        {name}
      </WritingProgress>
      <LessonWait progress={progress} />
    </StepScreen>
  );
}
