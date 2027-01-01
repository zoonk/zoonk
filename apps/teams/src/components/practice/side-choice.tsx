"use client";

import { useCompany } from "@/components/app/company-context";
import { PracticeFace } from "@/components/look/practice-face";
import { toFacePerson } from "@/components/look/to-face-person";
import { getCompanyPath } from "@/lib/company-paths";
import { getColleaguePath } from "@/lib/practice-paths";
import { type PracticePerson } from "@zoonk/core/practice/practice-person";
import { type FacePerson, PersonFace } from "@zoonk/learn/_components/person-face";
import { LearnLink } from "@zoonk/learn/learn-link";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { buttonVariants } from "@zoonk/ui/components/button";
import { UserRoundIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { startColleagueAction } from "./practice-actions";
import { PracticeStage, StageMiddle } from "./practice-stage";
import { useWho } from "./practice-words";
import { usePracticeAction } from "./use-practice-action";

const FACE = 128;

function Side({
  children,
  face,
  isBusy,
  onPick,
}: {
  children: React.ReactNode;
  face: React.ReactNode;
  isBusy: boolean;
  onPick: () => void;
}) {
  return (
    <button
      className="hover:bg-foreground/3 active:bg-foreground/6 focus-visible:ring-ring/50 flex w-40 flex-col items-center gap-3 rounded-xl px-2 py-4 text-sm font-medium outline-none focus-visible:ring-[3px]"
      disabled={isBusy}
      onClick={onPick}
      type="button"
    >
      {face}
      {children}
    </button>
  );
}

function MyFace({ me }: { me?: FacePerson }) {
  return (
    <PersonFace isNamed person={me ?? { id: "", name: "" }} size={FACE}>
      {me ? undefined : <UserRoundIcon className="size-2/5" />}
    </PersonFace>
  );
}

/** Two colleagues, one conversation: each is themselves or the made-up person. */
export function PickSide({
  children,
  exitHref,
  isBusy = false,
  me,
  onPick,
  person,
}: {
  /** Under the two. */
  children?: React.ReactNode;
  exitHref: string;
  isBusy?: boolean;
  /** Left out for a visitor, whom we don't know. */
  me?: FacePerson;
  onPick: (side: "answer" | "play") => void;
  person: PracticePerson;
}) {
  const t = useExtracted();
  const who = useWho();

  return (
    <PracticeStage>
      <TaskFrame exitHref={exitHref}>
        <StageMiddle className="gap-8">
          <h1 className="text-title text-balance">
            {t({
              description:
                "Title when two colleagues practice together: each one picks which side they play, themselves or the invented person.",
              message: "Who do you play?",
            })}
          </h1>
          <div className="flex flex-wrap justify-center gap-4">
            <Side face={<MyFace me={me} />} isBusy={isBusy} onPick={() => onPick("answer")}>
              {t({
                description:
                  "A choice under “Who do you play?”: they answer as themselves, and a colleague plays the other person.",
                message: "Yourself",
              })}
            </Side>
            <Side
              face={<PracticeFace person={person} size={FACE} />}
              isBusy={isBusy}
              onPick={() => onPick("play")}
            >
              {who(person)}
            </Side>
          </div>
          {children}
        </StageMiddle>
      </TaskFrame>
    </PracticeStage>
  );
}

export function ColleagueChoice({
  company,
  person,
  situationId,
  workId,
}: {
  company: string;
  person: PracticePerson;
  situationId: string;
  workId: string | null;
}) {
  const t = useExtracted();
  const start = usePracticeAction();
  const mine = useCompany();
  const { drawnFace, personId, personName } = mine?.current ?? {};

  return (
    <PickSide
      exitHref={getCompanyPath(company, `/practice/${situationId}`)}
      isBusy={start.isBusy}
      me={
        personId && personName
          ? toFacePerson({
              id: personId,
              look: { drawnFace: drawnFace ?? null, photo: mine?.account.image ?? null },
              name: personName,
            })
          : undefined
      }
      onPick={(side) =>
        start.run(() => startColleagueAction({ company, isHard: false, side, situationId, workId }))
      }
      person={person}
    >
      <LearnLink className={buttonVariants({ variant: "ghost" })} href={getColleaguePath(company)}>
        {t({
          description: "Row for whoever joins a practice a colleague started.",
          message: "I have a code",
        })}
      </LearnLink>
    </PickSide>
  );
}
