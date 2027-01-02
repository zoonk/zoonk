"use client";

import { Choices } from "@/components/app/choices";
import { FormSheet } from "@/components/app/form-sheet";
import { TextField } from "@/components/app/text-field";
import { useMeetingWays } from "@/components/family/meeting-place";
import { offerMeetingsAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type getMyMeetings } from "@zoonk/core/schools/messages/get-messages";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type Evening, type WeekHour, toEvenings } from "./to-evenings";

type Seen = Extract<Awaited<ReturnType<typeof getMyMeetings>>, { status: "ready" }>["data"];
type Way = Seen[number]["how"];

const UNSAID: Evening = { day: "", ends: "", starts: "" };
/** In minutes. */
// oxlint-disable-next-line no-magic-numbers -- Each is the length a teacher picks by its own number.
const LENGTHS = [10, 15, 20, 30] as const;
const WAYS = ["inPerson", "phone", "video"] as const satisfies Way[];

/** A day and hours the week doesn't show: a Saturday, or from half past six. */
function OwnEvening({
  evening,
  onChange,
  today,
}: {
  evening: Evening;
  onChange: (evening: Evening) => void;
  today: string;
}) {
  const t = useExtracted();

  return (
    <div className="grid grid-cols-2 gap-x-3 gap-y-6">
      <div className="col-span-full">
        <TextField
          label={t("Day")}
          min={today}
          onChange={(day) => onChange({ ...evening, day })}
          type="date"
          value={evening.day}
        />
      </div>
      <TextField
        label={t("Starts")}
        onChange={(starts) => onChange({ ...evening, starts })}
        type="time"
        value={evening.starts}
      />
      <TextField
        label={t("Ends")}
        onChange={(ends) => onChange({ ...evening, ends })}
        type="time"
        value={evening.ends}
      />
    </div>
  );
}

/** Whom the hours are for, how long each talk is and where, all filled in already. */
export function OfferSheet({
  classes,
  hours,
  onClose,
  onOffered,
  today,
}: {
  classes: readonly { id: string; name: string }[];
  /** Null to write them, where the week doesn't show them. */
  hours: readonly WeekHour[] | null;
  onClose: () => void;
  onOffered: () => void;
  today: string;
}) {
  const t = useExtracted();
  const ways = useMeetingWays();
  const [own, setOwn] = useState(UNSAID);
  const isSaid = hours !== null || (own.day !== "" && own.starts !== "" && own.starts < own.ends);
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [minutes, setMinutes] = useState<number>(LENGTHS[0]);
  const [how, setHow] = useState<Way>("inPerson");
  const [place, setPlace] = useState("");
  const className = classes.find(({ id }) => id === classId)?.name ?? "";

  const { change, pending } = useChange({
    needsLink: t("Paste the video’s link"),
    noTimes: t("No time fits there. Look at the hours again."),
  });

  const offer = () =>
    change(
      () =>
        offerMeetingsAction({
          classId,
          evenings: hours ? toEvenings(hours) : [own],
          how,
          minutes,
          personIds: null,
          place: how === "phone" ? null : place || null,
        }),
      {
        onDone: () => {
          onOffered();
          showSuccessToast(t("Families can pick a time now"));
        },
      },
    );

  return (
    <FormSheet
      action={t({
        description:
          "[to-class] On a button. A teacher sends the hours they can meet to a class, such as 7B.",
        message: "Send to {className}",
        values: { className },
      })}
      busy={pending}
      canSave={isSaid && classId !== "" && (how !== "video" || place !== "")}
      onClose={onClose}
      onSubmit={offer}
      title={
        hours
          ? t({
              description: "How many hours a teacher can meet families in.",
              message: "{count, plural, one {# hour} other {# hours}}",
              values: { count: hours.length },
            })
          : t({
              description:
                "[button] A day and hours a teacher can meet families in, which the week on the page doesn't show. It's also the title of what it opens.",
              message: "Other hours",
            })
      }
    >
      {!hours && <OwnEvening evening={own} onChange={setOwn} today={today} />}
      {classes.length > 1 && (
        <Choices label={t("Class")}>
          {classes.map(({ id, name }) => (
            <Toggle
              key={id}
              onPressedChange={() => setClassId(id)}
              pressed={id === classId}
              size="lg"
              variant="outline"
            >
              {name}
            </Toggle>
          ))}
        </Choices>
      )}
      <Choices label={t("Each talk")}>
        {LENGTHS.map((length) => (
          <Toggle
            key={length}
            onPressedChange={() => setMinutes(length)}
            pressed={length === minutes}
            size="lg"
            variant="outline"
          >
            {t("{minutes, number} min", { minutes: length })}
          </Toggle>
        ))}
      </Choices>
      <Choices label={t("How")}>
        {WAYS.map((way) => (
          <Toggle
            key={way}
            onPressedChange={() => setHow(way)}
            pressed={way === how}
            size="lg"
            variant="outline"
          >
            {ways[way]}
          </Toggle>
        ))}
      </Choices>
      {how !== "phone" && (
        <TextField
          inputMode={how === "video" ? "url" : "text"}
          label={how === "video" ? t("Video link") : t("Room")}
          onChange={setPlace}
          value={place}
        />
      )}
    </FormSheet>
  );
}
