import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { FlagIcon } from "lucide-react";
import { getExtracted } from "next-intl/server";
import { Drawing, TextLines, UNKNOWN } from "./drawing-kit";
import { SpokenQuestion } from "./language-scenes";
import { Mono, SceneBody, SceneCard, SceneRow, SceneRows } from "./scene-kit";

const WEEKS = Array.from({ length: 8 }, (_, index) => index + 1);

/** Mock exams' pain: nothing between today and exam day, and no score until then. */
export async function EmptyTrack() {
  const t = await getExtracted();

  return (
    <Drawing className="max-w-136">
      <span className="text-readout text-[6rem] sm:text-[8rem]">
        {UNKNOWN}
        <span className="text-muted-foreground text-xl font-medium tracking-[-0.01em] sm:text-2xl">
          {` ${t("your score")}`}
        </span>
      </span>
      <span className="bg-surface-3 rounded-meter mt-5 block h-2.5 w-full" />
      <div className="mt-10 flex h-36 items-end gap-2 sm:h-44 sm:gap-3">
        {WEEKS.map((week) => (
          <span className="border-input h-full flex-1 rounded-lg border border-dashed" key={week} />
        ))}
        <span className="flex w-9 shrink-0 flex-col items-center justify-end">
          <FlagIcon aria-hidden="true" className="size-6" />
        </span>
      </div>
      <div className="mt-2.5 flex justify-between">
        <Mono>{t("Today")}</Mono>
        <Mono>{t("Exam day")}</Mono>
      </div>
    </Drawing>
  );
}

/** Conversation practice's pain: the question, and nothing to say back. */
export async function FrozenReply() {
  return (
    <Drawing className="max-w-lg py-6">
      <SpokenQuestion />
    </Drawing>
  );
}

/** Writing feedback's pain: an essay handed in, and nothing written back. */
export async function UnmarkedEssay() {
  const t = await getExtracted();

  return (
    <Drawing className="max-w-120">
      <div className="ring-border bg-card -rotate-2 rounded-xl px-7 py-8 ring-1 ring-inset">
        <p className="text-lg font-semibold">{t("Does social media help democracy?")}</p>
        <TextLines className="mt-5" count={12} />
      </div>
      <div className="mt-6 flex items-center justify-between px-2">
        <Mono>{t("Handed in 3 weeks ago")}</Mono>
        <span className="text-readout text-5xl">{UNKNOWN}</span>
      </div>
    </Drawing>
  );
}

/** Challenges' pain: a chapter ticked off, and no way to tell what stuck. */
export async function DoneButUnsure() {
  const t = await getExtracted();

  return (
    <Drawing className="max-w-lg">
      <SceneCard>
        <SceneBody className="py-2">
          <SceneRows>
            {[t("Chapter 1"), t("Chapter 2"), t("Chapter 3")].map((chapter) => (
              <SceneRow
                key={chapter}
                lead={<DoneMark className="size-3.5" />}
                muted
                trail={<Mono>{t("Done")}</Mono>}
              >
                {chapter}
              </SceneRow>
            ))}
          </SceneRows>
        </SceneBody>
      </SceneCard>
      <p className="text-readout mt-8 text-center text-[6rem] sm:text-[8rem]">{UNKNOWN}</p>
    </Drawing>
  );
}

/** Certificates' pain: a finished course, and an empty frame. */
export async function EmptyFrame() {
  const t = await getExtracted();

  return (
    <Drawing className="max-w-120">
      <div className="border-input flex aspect-4/3 flex-col items-center justify-center rounded-xl border-2 border-dashed">
        <span className="text-muted-foreground text-lg font-medium">{t("Nothing to show")}</span>
      </div>
      <div className="mt-5 flex items-center gap-3">
        <DoneMark />
        <span className="text-sm font-medium">{t("Spanish, level B1")}</span>
        <Mono className="ms-auto">{t("96 lessons")}</Mono>
      </div>
    </Drawing>
  );
}
