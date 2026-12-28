"use client";

import { Choices } from "@/components/app/choices";
import { getSentMessagePath, getTalkPath } from "@/lib/family-paths";
import {
  sendMessageAction,
  sendToSchoolAction,
  takeBackMessageAction,
} from "@/lib/message-actions";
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
import { safeAsync } from "@zoonk/utils/error";
import { LanguagesIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { KeptNote } from "./kept-note";
import { useLanguageName } from "./use-language-name";
import { ALL, type Recipients, SOME, WhoFor, listChosen } from "./who-for";

type Asks = "choice" | "file" | "nothing" | "signature" | "yesNo";

const FEWEST_OPTIONS = 2;

function OptionFields({
  onChange,
  options,
}: {
  onChange: (options: string[]) => void;
  options: readonly string[];
}) {
  const t = useExtracted();

  return (
    <div className="flex max-w-md flex-col gap-2">
      {options.map((option, index) => (
        <Input
          aria-label={t("Answer {number, number}", { number: index + 1 })}
          // oxlint-disable-next-line react/no-array-index-key -- An answer is its place, and none moves.
          key={index}
          maxLength={MAX_OPTION}
          onChange={(event) =>
            onChange(options.map((one, at) => (at === index ? event.target.value : one)))
          }
          placeholder={t("Answer {number, number}", { number: index + 1 })}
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

/** What it says, in how many languages it goes, and whose family wouldn't get it. */
function DeliveryDetails({ people, picked }: { people: Recipients["students"]; picked: boolean }) {
  const t = useExtracted();
  const format = useFormatter();
  const nameLanguage = useLanguageName();
  const languages = [...new Set(people.flatMap((student) => student.languages))];
  const silent = people.filter((student) => student.adults.length === 0);

  if (!picked && languages.length <= 1 && silent.length === 0) {
    return null;
  }

  return (
    <div className="flex flex-col gap-3" role="status">
      {picked && <p className="text-sm">{format.list(people.map(({ name }) => name))}</p>}
      {languages.length > 1 && (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <LanguagesIcon aria-hidden="true" className="size-4 shrink-0" />
          {format.list(languages.map((language) => nameLanguage(language)))}
        </p>
      )}
      {silent.length > 0 && (
        <p className="flex items-center gap-2 text-sm">
          <TriangleAlertIcon aria-hidden="true" className="text-warning size-4 shrink-0" />
          {t({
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
 * Writes to families. From a student's page it's for that family alone, and from a class it starts with the fewest it could
 * be for, with the whole class one tap away.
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
  const askNames = useAskNames();
  const students = recipients?.students ?? [];

  const { change, pending } = useChange({
    classChanged: t("This class changed. Look at who it’s for again."),
    nobodyToTell: t("None of these families gets messages yet."),
  });

  const isReached = new Set(
    students.flatMap(({ adults, personId }) => (adults.length > 0 ? [personId] : [])),
  );

  const [who, setWho] = useState(() => {
    const first = recipients?.groups.find(({ personIds }) =>
      personIds.some((id) => isReached.has(id)),
    );

    return forPersonId ? SOME : (first?.id ?? SOME);
  });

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

  const toAsks = () => {
    if (asks === "nothing") {
      return null;
    }

    return asks === "choice" ? { kind: asks, options: given } : { kind: asks };
  };

  const takeBack = async (deliveryId: string) => {
    const { data } = await safeAsync(() => takeBackMessageAction({ deliveryId }));

    if (data?.status === "ready") {
      router.push("/messages");
      router.refresh();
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

          showSuccessToast(t({ description: "A message to families left.", message: "Sent" }), {
            label: t("Undo"),
            onClick: () => void takeBack(deliveryId),
          });
        },
      },
    );
  };

  return (
    <>
      {recipients && !forPersonId && (
        <WhoFor
          onPick={setPicked}
          onWho={setWho}
          picked={picked}
          recipients={recipients}
          who={who}
        />
      )}
      <div className="flex flex-col gap-3">
        <Textarea
          aria-label={t("Your message")}
          className="min-h-36 rounded-2xl p-4 text-base"
          maxLength={MAX_WORDS}
          onChange={(event) => setWords(event.target.value)}
          placeholder={t("Your message")}
          value={words}
        />
        <KeptNote />
      </div>
      <Choices label={t("What do you need back?")}>
        {(["nothing", "yesNo", "signature", "file", "choice"] as const).map((kind) => (
          <Toggle
            key={kind}
            onPressedChange={() => setAsks(kind)}
            pressed={asks === kind}
            size="lg"
            variant="outline"
          >
            {askNames[kind]}
          </Toggle>
        ))}
      </Choices>
      {asks === "choice" && <OptionFields onChange={setOptions} options={options} />}
      <DeliveryDetails people={people} picked={!forPersonId && who === SOME && people.length > 0} />
      <BottomBar>
        <BottomBarActions>
          <EnterButton busy={pending} disabled={!canSend} enter="off" onClick={send} size="lg">
            {t("Send")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
