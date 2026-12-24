"use client";

import { Choices } from "@/components/app/choices";
import {
  sendMessageAction,
  sendToSchoolAction,
  takeBackMessageAction,
} from "@/lib/message-actions";
import { getSentMessagePath, getTalkPath } from "@/lib/school-paths";
import { useChange } from "@/lib/use-change";
import { type seeRecipients } from "@zoonk/core/schools/messages/find-recipients";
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
import { type z } from "zod";
import { useLanguageName } from "./use-language-name";

type Recipients = z.output<typeof seeRecipients.output>;
type Group = Recipients["groups"][number];
type Asks = "choice" | "file" | "nothing" | "signature" | "yesNo";

const ALL = "all";
const SOME = "some";
const FEWEST_OPTIONS = 2;

/** "15 in 7B who didn't answer “Bring a jar”", from what they have in common. */
function useGroupName() {
  const t = useExtracted();

  return ({ personIds: { length: count }, title, why }: Group): string => {
    if (why === "away") {
      return t({
        description: "Students who aren't at school today, as people to write to.",
        message: "{count, plural, one {# away today} other {# away today}}",
        values: { count },
      });
    }

    return why === "notHandedIn"
      ? t({
          description: "Students who didn't hand in one piece of work, as people to write to.",
          message: "{count, number} without “{title}”",
          values: { count, title: title ?? "" },
        })
      : t({
          description:
            "Students whose family didn't say yes to an earlier message, as people to write to.",
          message: "{count, number} no answer to “{title}”",
          values: { count, title: title ?? "" },
        });
  };
}

function PickStudents({
  onToggle,
  picked,
  students,
}: {
  onToggle: (personId: string) => void;
  picked: ReadonlySet<string>;
  students: Recipients["students"];
}) {
  const t = useExtracted();

  return (
    <div aria-label={t("Students")} className="flex flex-wrap gap-2" role="group">
      {students.map(({ name, personId }) => (
        <Toggle
          key={personId}
          onPressedChange={() => onToggle(personId)}
          pressed={picked.has(personId)}
          size="lg"
          variant="outline"
        >
          {name}
        </Toggle>
      ))}
    </div>
  );
}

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

/** Writes to families. It starts with the fewest it could be for, and the whole class is one tap away. */
export function NewMessage({
  classId,
  forPersonId,
  recipients,
  schoolId,
}: {
  /** Null for a message to the whole school. */
  classId: string | null;
  forPersonId?: string;
  recipients: Recipients | null;
  schoolId: string;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const router = useRouter();
  const nameGroup = useGroupName();
  const nameLanguage = useLanguageName();
  const askNames = useAskNames();
  const students = recipients?.students ?? [];
  const groups = recipients?.groups ?? [];

  const { change, pending } = useChange({
    classChanged: t("This class changed. Look at who it’s for again."),
    nobodyToTell: t("None of these families gets messages yet."),
  });

  const [who, setWho] = useState(forPersonId ? SOME : (groups[0]?.id ?? SOME));
  const [picked, setPicked] = useState<ReadonlySet<string>>(
    () => new Set(forPersonId ? [forPersonId] : []),
  );
  const [words, setWords] = useState("");
  const [asks, setAsks] = useState<Asks>("nothing");
  const [options, setOptions] = useState<string[]>(["", ""]);

  const group = groups.find(({ id }) => id === who);
  const chosen = new Set(
    who === ALL ? students.map(({ personId }) => personId) : (group?.personIds ?? [...picked]),
  );

  const people = students.filter(({ personId }) => chosen.has(personId));
  const languages = [...new Set(people.flatMap((student) => student.languages))];
  const silent = people.filter((student) => student.languages.length === 0);
  const given = options.map((option) => option.trim()).filter(Boolean);

  const canSend =
    words.trim() !== "" &&
    (classId === null || chosen.size > 0) &&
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
      {recipients && (
        <div className="flex flex-col gap-4">
          <Choices label={t("Who needs this?")}>
            {groups.map((one) => (
              <Toggle
                key={one.id}
                onPressedChange={() => setWho(one.id)}
                pressed={who === one.id}
                size="lg"
                variant="outline"
              >
                {nameGroup(one)}
              </Toggle>
            ))}
            <Toggle
              onPressedChange={() => setWho(SOME)}
              pressed={who === SOME}
              size="lg"
              variant="outline"
            >
              {t({
                description: "Picks one or a few students whose families get a message.",
                message: "Pick students",
              })}
            </Toggle>
            <Toggle
              onPressedChange={() => setWho(ALL)}
              pressed={who === ALL}
              size="lg"
              variant="outline"
            >
              {t({
                description: "A message went to every family of one class, such as 7B.",
                message: "All of {name}",
                values: { name: recipients.className },
              })}
            </Toggle>
          </Choices>
          {who === SOME && (
            <PickStudents
              onToggle={(personId) =>
                setPicked(
                  (earlier) =>
                    new Set(
                      earlier.has(personId)
                        ? [...earlier].filter((id) => id !== personId)
                        : [...earlier, personId],
                    ),
                )
              }
              picked={picked}
              students={students}
            />
          )}
        </div>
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
