"use client";

import { Choices } from "@/components/app/choices";
import { FormSheet } from "@/components/app/form-sheet";
import { useMeetingWays } from "@/components/family/meeting-times";
import { cancelMeetingAction, offerMeetingsAction } from "@/lib/message-actions";
import { useChange } from "@/lib/use-change";
import { type getMyMeetings } from "@zoonk/core/schools/messages/get-messages";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { Input } from "@zoonk/ui/components/input";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { Toggle } from "@zoonk/ui/components/toggle";
import { getIsoDay } from "@zoonk/utils/calendar-day";
import { PlusIcon, XIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useId, useState } from "react";

type Seen = Extract<Awaited<ReturnType<typeof getMyMeetings>>, { status: "ready" }>["data"];
type Way = Seen["times"][number]["how"];

const LENGTHS = [10, 15, 20, 30] as const;
const WAYS = ["inPerson", "phone", "video"] as const satisfies Way[];

/** An evening, how long each talk is and where, said once. Every family of the class gets to pick. */
function OfferTimes({
  classes,
  onClose,
  tomorrow,
}: {
  classes: readonly { id: string; name: string }[];
  onClose: () => void;
  tomorrow: string;
}) {
  const t = useExtracted();
  const ways = useMeetingWays();
  const [forClass, onDay, from, to, where] = [useId(), useId(), useId(), useId(), useId()];
  const [classId, setClassId] = useState(classes[0]?.id ?? "");
  const [day, setDay] = useState(tomorrow);
  const [starts, setStarts] = useState("18:00");
  const [ends, setEnds] = useState("20:00");
  const [minutes, setMinutes] = useState<number>(LENGTHS[0]);
  const [how, setHow] = useState<Way>("inPerson");
  const [place, setPlace] = useState("");

  const { change, pending } = useChange({
    needsLink: t("Paste the video’s link"),
    noTimes: t("No time fits there. Look at the hours again."),
  });

  return (
    <FormSheet
      action={t({ description: "[button] Asks families to pick a time.", message: "Ask families" })}
      busy={pending}
      canSave={classId !== "" && day !== "" && starts < ends && (how !== "video" || place !== "")}
      onClose={onClose}
      onSubmit={() =>
        change(
          () =>
            offerMeetingsAction({
              classId,
              evenings: [{ day, ends, starts }],
              how,
              minutes,
              personIds: null,
              place: place || null,
            }),
          {
            onDone: () => {
              onClose();
              showSuccessToast(t("Families can pick a time now"));
            },
          },
        )
      }
      title={t("Talk with families")}
    >
      {classes.length > 1 && (
        <Field>
          <FieldLabel htmlFor={forClass}>{t("Class")}</FieldLabel>
          <NativeSelect
            id={forClass}
            onChange={(event) => setClassId(event.target.value)}
            value={classId}
          >
            {classes.map(({ id, name }) => (
              <NativeSelectOption key={id} value={id}>
                {name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
      )}
      <Field>
        <FieldLabel htmlFor={onDay}>{t("Day")}</FieldLabel>
        <Input
          id={onDay}
          onChange={(event) => setDay(event.target.value)}
          required
          type="date"
          value={day}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field>
          <FieldLabel htmlFor={from}>{t({ description: "An hour.", message: "From" })}</FieldLabel>
          <Input
            id={from}
            onChange={(event) => setStarts(event.target.value)}
            required
            type="time"
            value={starts}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor={to}>{t({ description: "An hour.", message: "To" })}</FieldLabel>
          <Input
            id={to}
            onChange={(event) => setEnds(event.target.value)}
            required
            type="time"
            value={ends}
          />
        </Field>
      </div>
      <Choices label={t("Each talk")}>
        {LENGTHS.map((length) => (
          <Toggle
            key={length}
            onPressedChange={() => setMinutes(length)}
            pressed={minutes === length}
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
            pressed={how === way}
            size="lg"
            variant="outline"
          >
            {ways[way]}
          </Toggle>
        ))}
      </Choices>
      {how !== "phone" && (
        <Field>
          <FieldLabel htmlFor={where}>{how === "video" ? t("Video link") : t("Room")}</FieldLabel>
          <Input
            id={where}
            inputMode={how === "video" ? "url" : "text"}
            onChange={(event) => setPlace(event.target.value)}
            value={place}
          />
        </Field>
      )}
    </FormSheet>
  );
}

/** A teacher's talks with families: who comes when, and the times still free. */
export function Meetings({
  classes,
  schoolId,
  seen: { times, timeZone },
  tomorrow,
}: {
  classes: readonly { id: string; name: string }[];
  schoolId: string;
  seen: Seen;
  tomorrow: string;
}) {
  const t = useExtracted();
  const format = useFormatter();
  const { change, pending } = useChange();
  const [isOffering, setIsOffering] = useState(false);

  const days = Map.groupBy(times, ({ startsAt }) =>
    getIsoDay({ now: new Date(startsAt), timeZone }),
  );

  return (
    <>
      <Button
        className="self-start"
        icon={<PlusIcon aria-hidden="true" />}
        onClick={() => setIsOffering(true)}
        size="lg"
        variant={times.length > 0 ? "outline" : "default"}
      >
        {t({ description: "[button] A teacher says when they can meet.", message: "Offer times" })}
      </Button>
      {[...days].map(([day, own]) => (
        <PageSection key={day}>
          <PageSectionTitle>
            {format.dateTime(new Date(own[0]?.startsAt ?? day), {
              day: "numeric",
              month: "long",
              timeZone,
              weekday: "long",
            })}
          </PageSectionTitle>
          <ListGroup>
            {own.map(({ child, id, startsAt, takenBy }) => (
              <ListRow className="items-center" key={id}>
                <span className="w-20 shrink-0 font-mono text-sm tabular-nums">
                  {format.dateTime(new Date(startsAt), {
                    hour: "numeric",
                    minute: "2-digit",
                    timeZone,
                  })}
                </span>
                <ListRowContent>
                  <ListRowTitle className={child ? undefined : "text-muted-foreground"}>
                    {child ?? t({ description: "A time nobody took.", message: "Free" })}
                  </ListRowTitle>
                  {takenBy && <ListRowDescription>{takenBy}</ListRowDescription>}
                </ListRowContent>
                <Button
                  aria-label={t("Take this time out")}
                  disabled={pending}
                  onClick={() => change(() => cancelMeetingAction({ schoolId, slotId: id }))}
                  size="icon-lg"
                  variant="ghost"
                >
                  <XIcon aria-hidden="true" />
                </Button>
              </ListRow>
            ))}
          </ListGroup>
        </PageSection>
      ))}
      {isOffering && (
        <OfferTimes classes={classes} onClose={() => setIsOffering(false)} tomorrow={tomorrow} />
      )}
    </>
  );
}
