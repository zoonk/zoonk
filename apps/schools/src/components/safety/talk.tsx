"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { TaskClose } from "@zoonk/learn/_components/task-close";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button, buttonVariants } from "@zoonk/ui/components/button";
import { StepFrame } from "@zoonk/ui/components/step-frame";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { getKindPicture } from "../look/kind-stickers";
import { KindPicture } from "../look/picture";
import { QuestionPage } from "../look/question-page";
import { type OwnStudent } from "../student-app/own-student";
import { isAdult } from "../student-app/student-ages";
import { type Talk as TalkView } from "./read-talk";
import { askForPersonAction } from "./talk-actions";
import { type Helper, OnTheWay, OneHelper, PickHelper } from "./talk-faces";
import { NobodyThere, NobodyYet } from "./talk-help";
import { useFreshTalk } from "./use-fresh-talk";

const LEAVE = <TaskClose href="/today" toApp />;

/** Who knows, and who's on their way. Once the school's minutes ran out, something to do besides waiting. */
function Asked({
  student,
  talk: { asked, helpers, lines },
}: {
  student: OwnStudent;
  talk: TalkView;
}) {
  const known = helpers.filter(({ personId }) => asked?.knownIds.includes(personId));
  const coming = helpers.find(({ personId }) => personId === asked?.comingId);
  const one = coming ?? (known.length === 1 ? known[0] : undefined);

  return (
    <StepFrame top={LEAVE}>
      {one ? (
        <OnTheWay helper={one} isComing={coming !== undefined} student={student} />
      ) : (
        <NobodyYet helpers={known} lines={lines} />
      )}
    </StepFrame>
  );
}

/** The free line first, and whoever hears tomorrow one press away. */
function CallFirst({
  line,
  onAskSchool,
}: {
  line: TalkView["lines"][number];
  /** Left out where the school has nobody to ask. */
  onAskSchool?: () => void;
}) {
  const t = useExtracted();

  return (
    <StepFrame
      bar={
        <BottomBar>
          <BottomBarActions
            secondary={
              onAskSchool && (
                <Button onClick={onAskSchool} size="xl" variant="outline">
                  {t({
                    description:
                      "[button] At night, under a country's help line: asks an adult of the school, who hears of it and comes on the next school day.",
                    message: "Ask somebody at school",
                  })}
                </Button>
              )
            }
          >
            <a className={buttonVariants({ size: "xl" })} href={`tel:${line.phone}`}>
              {t({ description: "[button] Calls a phone number.", message: "Call now" })}
            </a>
          </BottomBarActions>
        </BottomBar>
      }
      top={LEAVE}
    >
      <NobodyThere line={line} />
    </StepFrame>
  );
}

/** One face and one large button, which carries the hand for whoever doesn't read it. */
function AskOne({
  helper,
  isForAdult,
  onAsked,
  onBack,
}: {
  helper: Helper;
  isForAdult: boolean;
  onAsked: (talk: TalkView) => void;
  /** Back to the others. Left out when there's nobody else. */
  onBack?: () => void;
}) {
  const t = useExtracted();
  const [hasFailed, setHasFailed] = useState(false);
  const [isAsking, startAsking] = useTransition();

  const askWords = t({
    description:
      "[button] A student asks an adult at school to come and talk. {name} is the adult.",
    message: "Ask {name} to come",
    values: { name: helper.shortName },
  });

  const ask = () =>
    startAsking(async () => {
      const { data } = await safeAsync(() => askForPersonAction(helper.personId));
      setHasFailed(!data);

      if (data) {
        onAsked(data);
      }
    });

  return (
    <StepFrame
      bar={
        <BottomBar note={hasFailed && <ChangeSaveError />}>
          <EnterButton
            busy={isAsking}
            className={cn(!isForAdult && "h-24 gap-4 rounded-3xl text-lg lg:min-w-96")}
            enter="off"
            onClick={ask}
          >
            {!isForAdult && (
              <span className="bg-background grid size-16 shrink-0 place-items-center rounded-full">
                <KindPicture className="size-11" kind="askAdult" size={44} />
              </span>
            )}
            <span className="text-balance whitespace-normal">{askWords}</span>
          </EnterButton>
        </BottomBar>
      }
      top={onBack ? <TaskClose onPress={onBack} /> : LEAVE}
    >
      <OneHelper heard={askWords} helper={helper} />
    </StepFrame>
  );
}

/**
 * A student asks for a person: whom, then one button. Nothing asks why, nothing makes a sound by itself, and nothing
 * on it says anything to whoever sits beside them.
 */
export function Talk({ first, student }: { first: TalkView; student: OwnStudent }) {
  const t = useExtracted();
  const [talk, setTalk] = useFreshTalk(first);
  const [picked, setPicked] = useState<Helper | null>(null);
  const [isLooking, setIsLooking] = useState(false);
  const { asked, helpers, isAnybodyThere, lines } = talk;
  const [line] = lines;
  const isAlone = helpers.length === 1;
  const helper = picked ?? (isAlone ? helpers[0] : undefined);
  const isNobodyThere = helpers.length === 0 || (!isAnybodyThere && !isLooking);

  if (asked && (asked.comingId || asked.knownIds.length > 0)) {
    return <Asked student={student} talk={talk} />;
  }

  if (line && isNobodyThere) {
    return (
      <CallFirst
        line={line}
        onAskSchool={helpers.length > 0 ? () => setIsLooking(true) : undefined}
      />
    );
  }

  if (helper) {
    return (
      <AskOne
        helper={helper}
        isForAdult={isAdult(student.age)}
        onAsked={setTalk}
        onBack={isAlone ? undefined : () => setPicked(null)}
      />
    );
  }

  return (
    <QuestionPage
      picture={getKindPicture("askAdult")}
      title={t({
        description:
          "Asks a student which of two adults at school should come. Their faces are under it.",
        message: "Who do you want to talk to?",
      })}
      top={LEAVE}
      wide
    >
      <PickHelper helpers={helpers} onPick={setPicked} />
    </QuestionPage>
  );
}
