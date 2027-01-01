"use client";

import { Choices } from "@/components/app/choices";
import { getSentMessagePath, getTalkPath } from "@/lib/family-paths";
import { sendMessageAction, sendToSchoolAction } from "@/lib/message-actions";
import { undo } from "@/lib/undo";
import { useChange } from "@/lib/use-change";
import { MAX_OPTION, MAX_WORDS, MOST_OPTIONS } from "@zoonk/core/schools/messages/message-asks";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Input } from "@zoonk/ui/components/input";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast, showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import {
  CameraIcon,
  CheckIcon,
  LanguagesIcon,
  ListIcon,
  type LucideIcon,
  PlusIcon,
  SignatureIcon,
  ThumbsUpIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { KeptNote } from "./kept-note";
import { useLanguageName } from "./use-language-name";
import { ALL, type Recipients, SOME, WhoFor, listChosen } from "./who-for";

type Asks = "choice" | "file" | "nothing" | "signature" | "yesNo";

const FEWEST_OPTIONS = 2;
/** Past these, how many more is enough: a teacher can't read a class of names under a box. */
const MOST_NAMES = 4;

function OptionFields({
  onChange,
  options,
}: {
  onChange: (options: string[]) => void;
  options: readonly string[];
}) {
  const t = useExtracted();

  const nameOption = (index: number) =>
    t({
      description: "[answer-option] One of the answers families choose from.",
      message: "Answer {number, number}",
      values: { number: index + 1 },
    });

  return (
    <div className="flex max-w-md flex-col gap-2">
      {options.map((option, index) => (
        <Input
          aria-label={nameOption(index)}
          // oxlint-disable-next-line react/no-array-index-key -- An answer is its place, and none moves.
          key={index}
          maxLength={MAX_OPTION}
          onChange={(event) =>
            onChange(options.map((one, at) => (at === index ? event.target.value : one)))
          }
          placeholder={nameOption(index)}
          value={option}
        />
      ))}
      {options.length < MOST_OPTIONS && (
        <Button
          className="self-start"
          edge="start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onChange([...options, ""])}
          variant="ghost"
        >
          {t("Add an answer")}
        </Button>
      )}
    </div>
  );
}

const ASK_ICONS = {
  choice: ListIcon,
  file: CameraIcon,
  nothing: CheckIcon,
  signature: SignatureIcon,
  yesNo: ThumbsUpIcon,
} as const satisfies Record<Asks, LucideIcon>;

function AskMark({ kind }: { kind: Asks }) {
  const Icon = ASK_ICONS[kind];
  return <Icon aria-hidden="true" />;
}

function useAskNames(): Record<Asks, string> {
  const t = useExtracted();

  return {
    choice: t({ description: "What a message to families asks back.", message: "Pick one" }),
    file: t({ description: "What a message to families asks back.", message: "A photo or file" }),
    nothing: t({ description: "What a message to families asks back.", message: "Nothing" }),
    signature: t({
      description: "What a message to families asks back.",
      message: "Their OK, signed",
    }),
    yesNo: t({ description: "What a message to families asks back.", message: "Yes or no" }),
  };
}

/** What a message asks back, if anything. */
function WhatTheyAnswer({ asks, onPick }: { asks: Asks; onPick: (asks: Asks) => void }) {
  const t = useExtracted();
  const askNames = useAskNames();

  return (
    <Choices
      label={t({
        description: "Over what a message to families asks back, such as yes or no.",
        message: "What do they answer?",
      })}
    >
      {(["nothing", "yesNo", "signature", "file", "choice"] as const).map((kind) => (
        <Toggle
          key={kind}
          onPressedChange={() => onPick(kind)}
          pressed={asks === kind}
          size="lg"
          variant="outline"
        >
          <AskMark kind={kind} />
          {askNames[kind]}
        </Toggle>
      ))}
    </Choices>
  );
}

/** In how many languages it goes, and whose family wouldn't get it. */
function DeliveryDetails({ people }: { people: Recipients["students"] }) {
  const t = useExtracted();
  const format = useFormatter();
  const nameLanguage = useLanguageName();
  const languages = [...new Set(people.flatMap((student) => student.languages))];
  const silent = people.filter((student) => student.adults.length === 0);

  if (languages.length <= 1 && silent.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3" role="status">
      {languages.length > 1 && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <LanguagesIcon aria-hidden="true" className="size-4 shrink-0" />
          {format.list(languages.map((language) => nameLanguage(language)))}
        </p>
      )}
      {silent.length > 0 && (
        <p className="flex items-center gap-2 text-sm">
          <TriangleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
          {silent.length > MOST_NAMES
            ? t({
                description:
                  "How many of a class's students have no adult who gets messages, before one is sent.",
                message: "Nobody gets messages for {count, number} students",
                values: { count: silent.length },
              })
            : t({
                description: "Names of students with no adult who gets messages.",
                message: "Nobody gets messages for {names}",
                values: { names: format.list(silent.map(({ name }) => name)) },
              })}
        </p>
      )}
    </div>
  );
}

/**
 * Writes to families. From a student's page it's for that family alone, and from a class it's for all of it: who gets it
 * and how many stand over the box and on the button, so a note about one child's pencils never goes to 26 families.
 */
export function NewMessage({
  classId,
  forPersonId,
  recipients,
  schoolId,
  startsWith = "",
}: {
  /** Null for a message to the whole school. */
  classId: string | null;
  forPersonId?: string;
  recipients: Recipients | null;
  schoolId: string;
  /** What's written already, for them to change. */
  startsWith?: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const students = recipients?.students ?? [];

  const { change, pending } = useChange({
    classChanged: t("This class changed. Look at who it’s for again."),
    nobodyToTell: t("None of these families gets messages yet."),
  });

  // A class's circle was pressed, so it's for that class until somebody says otherwise.
  const [who, setWho] = useState(forPersonId ? SOME : ALL);

  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(forPersonId ? [forPersonId] : []),
  );

  const [words, setWords] = useState(startsWith);
  const [asks, setAsks] = useState<Asks>("nothing");
  const [options, setOptions] = useState<string[]>(["", ""]);

  const chosen = recipients ? listChosen({ picked, recipients, who }) : picked;
  const people = students.filter(({ personId }) => chosen.has(personId));
  const given = options.map((option) => option.trim()).filter(Boolean);

  const canSend =
    words.trim() !== "" &&
    (classId === null || people.some(({ adults }) => adults.length > 0)) &&
    (asks !== "choice" || given.length >= FEWEST_OPTIONS);

  const reached = people.filter(({ adults }) => adults.length > 0);
  const isToOne = forPersonId !== undefined || (classId !== null && people.length === 1);

  const toMany = t({
    description: "[button] Sends a message to so many families.",
    message: "Send to {count, plural, one {# family} other {# families}}",
    values: { count: reached.length },
  });

  const sendWords =
    classId === null
      ? t({
          description: "[button] Sends a message to every family of a school.",
          message: "Send to the whole school",
        })
      : toMany;

  const toAsks = () => {
    if (asks === "nothing") {
      return null;
    }

    return asks === "choice" ? { kind: asks, options: given } : { kind: asks };
  };

  const takeBack = async (deliveryId: string) => {
    const answer = await undo("takeBackMessage", { deliveryId });

    if (answer?.status === "ready") {
      router.push("/messages");
    } else {
      showErrorToast(t("It’s already on its way"));
    }
  };

  const send = () => {
    const written = { asks: toAsks(), words };

    change(
      () =>
        classId === null
          ? sendToSchoolAction({ ...written, schoolId })
          : sendMessageAction({ ...written, classId, personIds: who === ALL ? null : [...chosen] }),
      {
        onDone: ({ deliveryId }) => {
          const isTalk = classId !== null && chosen.size === 1 && students.length > 1;
          router.push(isTalk ? getTalkPath(deliveryId) : getSentMessagePath(deliveryId));

          showSuccessToast(
            t({ description: "[message] A message to families left.", message: "Sent" }),
            { label: t("Undo"), onClick: () => void takeBack(deliveryId) },
          );
        },
      },
    );
  };

  return (
    <>
      {/* What's on its way can't change under whoever wrote it. */}
      <fieldset className="contents" disabled={pending}>
        {recipients && !forPersonId && (
          <WhoFor
            onChange={(next) => {
              setPicked(next.picked);
              setWho(next.who);
            }}
            picked={picked}
            recipients={recipients}
            who={who}
          />
        )}
        <div className="flex flex-col gap-3">
          <Textarea
            aria-label={t("Your message")}
            autoFocus
            className="min-h-44 rounded-xl p-4 text-lg"
            maxLength={MAX_WORDS}
            onChange={(event) => setWords(event.target.value)}
            placeholder={t({
              description: "In the empty box where a teacher writes to families.",
              message: "What do you want to say?",
            })}
            value={words}
          />
          <p className="text-muted-foreground text-sm text-pretty">
            {isToOne ? null : (
              <>
                {t({
                  description:
                    "Under a message to many families, for a teacher used to group chats: no family sees another's answer.",
                  message: "Each family answers only you.",
                })}{" "}
              </>
            )}
            <KeptNote />
          </p>
        </div>
        <WhatTheyAnswer asks={asks} onPick={setAsks} />
        {asks === "choice" && <OptionFields onChange={setOptions} options={options} />}
      </fieldset>
      <DeliveryDetails people={people} />
      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={pending} disabled={!canSend} enter="off" onClick={send} size="lg">
            {sendWords}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
