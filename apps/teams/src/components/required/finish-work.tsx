"use client";

import { TeamsLink } from "@/components/app/teams-link";
import { useChange } from "@/components/use-change";
import { signPolicyAction } from "@/lib/actions/finish-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { getGivenPath } from "@/lib/learn-paths";
import { getCertificatePath } from "@/lib/required-paths";
import { type seeWhatsLeft } from "@zoonk/core/teams/required/finish-mine";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { buttonVariants } from "@zoonk/ui/components/button";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { AskQuestion } from "./ask-question";
import { FromCompany } from "./from-company";
import { SignatureBox } from "./signature-box";
import { WrittenIn, useWrittenIn } from "./written-in";

type Left = z.output<typeof seeWhatsLeft.output>;
type Shown = { company: string; left: Left; workId: string };

const PERCENT = 100;

/** What goes on inside the course itself. */
const THEIRS: ReadonlySet<Left["waitsFor"][number]> = new Set([
  "check",
  "companyWords",
  "lessons",
  "practice",
  "time",
]);

type Signed = NonNullable<Left["policy"]>;

const NO_POLICY: Signed = { hash: "", language: "", title: null, words: "" };

function Policy(written: ReturnType<typeof useWrittenIn<Signed>>) {
  const t = useExtracted();
  const { said: policy } = written;

  return (
    <article className="flex flex-col gap-3">
      <Eyebrow>
        {t({
          description: "Over a company's own policy, which somebody reads and signs.",
          message: "Read and sign",
        })}
      </Eyebrow>
      <h1 className="text-title text-balance" lang={policy.language}>
        {policy.title}
      </h1>
      <WrittenIn {...written} />
      <p className="wrap-anywhere whitespace-pre-line" lang={policy.language}>
        {policy.words}
      </p>
    </article>
  );
}

/** The time a law fixes, as it is, and never a clock to wait out: lessons and practice fill it. */
function TimeLeft({ time }: { time: NonNullable<Left["time"]> }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2">
      <BigQuantity>
        {t({
          description: "Minutes somebody spent in a course, of the ones a law asks for.",
          message: "{done, number} of {least, number} min",
          values: time,
        })}
      </BigQuantity>
      <p className="text-muted-foreground text-sm">
        {t({
          description: "Under the minutes a law asks somebody to spend in a course.",
          message:
            "The law asks for this much time. You can stop and come back. Only you see your minutes.",
        })}
      </p>
    </div>
  );
}

function OthersPart({ waitsFor }: Pick<Left, "waitsFor">) {
  const t = useExtracted();

  const lines = [
    waitsFor.includes("inPerson") &&
      t({
        description: "What's left of a course: a part that somebody teaches in a room.",
        message: "Somebody at your company teaches the last part in person, and records it.",
      }),
    waitsFor.includes("signedSheet") &&
      t({
        description: "What's left of a course whose certificate is signed on paper.",
        message:
          "Your company prints your certificate for you to sign. It’s done once they add its photo.",
      }),
    waitsFor.includes("confirmation") &&
      t({
        description: "What's left of a task: whoever checks it has to say it was done.",
        message: "Somebody at your company checks it.",
      }),
  ].filter((line) => line !== false);

  return lines.map((line) => <p key={line}>{line}</p>);
}

function NextPart({ waitsFor }: Pick<Left, "waitsFor">) {
  const t = useExtracted();

  const titles = {
    check: t({
      description: "Title over the way back to a course: only its test at the end is left.",
      message: "The last questions are next",
    }),
    lessons: t({
      description: "Title over the way back to a course: some lessons are left.",
      message: "The lessons are next",
    }),
    practice: t({
      description: "Title over the way back to a course: a conversation to practice is left.",
      message: "The practice is next",
    }),
  };

  const next = (["practice", "lessons", "check"] as const).find((need) => waitsFor.includes(need));
  return next && <h1 className="text-title text-balance">{titles[next]}</h1>;
}

function Done({ code }: Pick<Left, "code">) {
  const t = useExtracted();

  return (
    <div className="flex flex-col items-start gap-5">
      <CheckIcon aria-hidden="true" className="text-success size-10" />
      <h1 className="text-title text-balance">
        {t({ description: "Somebody finished everything a course asks.", message: "All done" })}
      </h1>
      {code && (
        <TeamsLink
          className={buttonVariants({ size: "lg", variant: "outline" })}
          href={getCertificatePath(code)}
        >
          {t({
            description: "A button. Opens somebody's certificate of a course.",
            message: "See your certificate",
          })}
        </TeamsLink>
      )}
    </div>
  );
}

function FinishAction({
  company,
  drawing,
  left,
  textHash,
  workId,
}: Shown & {
  drawing: string;
  /** Of the words on their screen, in whichever language. Empty with nothing to sign. */
  textHash: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();
  const { isDone, name, waitsFor } = left;

  if (!isDone && textHash && waitsFor.includes("signature")) {
    return (
      <EnterButton
        busy={pending}
        onClick={() =>
          change(
            () =>
              signPolicyAction({
                company,
                input: {
                  ...(drawing && { drawing }),
                  how: drawing ? "drawn" : "tap",
                  name,
                  textHash,
                  workId,
                },
              }),
            {
              onReady: () => router.refresh(),
              refusals: {
                wordsChanged: t({
                  description: "A company changed its policy while somebody was reading it.",
                  message: "Your company just changed these words. Read them again.",
                }),
              },
            },
          )
        }
      >
        <TaskActionLabel>
          {t({
            description: "A button. Signs a company's policy after reading it.",
            message: "I read it and I sign",
          })}
        </TaskActionLabel>
      </EnterButton>
    );
  }

  if (!isDone && waitsFor.some((need) => THEIRS.has(need))) {
    return (
      <EnterLink href={getGivenPath(company, workId)} link={TeamsLink}>
        <TaskActionLabel>
          {t({ description: "A button. Goes back to a course's lessons.", message: "Go on" })}
        </TaskActionLabel>
      </EnterLink>
    );
  }

  return (
    <EnterLink href={getCompanyPath(company)} link={TeamsLink}>
      <TaskActionLabel>
        {t({
          description: "[button] Leaves a finished lesson for the Today page.",
          message: "Done",
        })}
      </TaskActionLabel>
    </EnterLink>
  );
}

export function FinishWork({ company, left, workId }: Shown) {
  const t = useExtracted();
  const [drawing, setDrawing] = useState("");
  const { answerers, code, isDone, name, ownPolicy, part, policy, time, title, waitsFor } = left;
  const { trainingId } = left;
  const written = useWrittenIn({ own: ownPolicy, shown: policy ?? NO_POLICY });
  const isToSign = !isDone && policy !== null && waitsFor.includes("signature");
  const isInLessons = waitsFor.includes("lessons") || waitsFor.includes("check");

  const isShort =
    !isDone && !isToSign && !isInLessons && time !== null && waitsFor.includes("time");

  return (
    <TaskFrame
      exitHref={getGivenPath(company, workId)}
      footer={
        <FinishAction
          company={company}
          drawing={drawing}
          left={left}
          textHash={written.said.hash}
          workId={workId}
        />
      }
      headerTitle={title}
      progress={
        isShort
          ? {
              label: t({
                description: "Names a bar of how long somebody spent on lessons.",
                message: "Time spent",
              }),
              value: (time.done / time.least) * PERCENT,
            }
          : undefined
      }
    >
      {isDone && <Done code={code} />}
      {isShort && <TimeLeft time={time} />}
      {isToSign && (
        <>
          <Policy {...written} />
          <SignatureBox drawing={drawing} name={name} onChange={setDrawing} />
        </>
      )}
      {!isDone && !isShort && !isToSign && (
        <>
          <NextPart waitsFor={waitsFor} />
          {!waitsFor.some((need) => THEIRS.has(need)) && <OthersPart waitsFor={waitsFor} />}
        </>
      )}
      {!isDone && <FromCompany part={part} />}
      {trainingId && answerers.length > 0 && (
        <AskQuestion answerers={answerers} company={company} trainingId={trainingId} />
      )}
    </TaskFrame>
  );
}
