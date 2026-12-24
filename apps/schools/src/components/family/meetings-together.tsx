"use client";

import { bookTogetherAction } from "@/lib/family-actions";
import { useChange } from "@/lib/use-change";
import { type listMeetingsTogether } from "@zoonk/core/schools/meetings/book-meeting";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useExtracted, useFormatter } from "next-intl";
import { type z } from "zod";

type Pick = z.output<typeof listMeetingsTogether.output>[number];

/** Every teacher who wants to talk, one after the other on one trip, booked with one tap. */
export function MeetingsTogether({ picks }: { picks: readonly Pick[] }) {
  const t = useExtracted();
  const format = useFormatter();
  const { change, pending } = useChange({
    taken: t("Someone just took one of those times. Look again."),
  });
  const ordered = picks.toSorted((a, b) => a.startsAt.localeCompare(b.startsAt));
  const [first, ...rest] = ordered;

  if (!first) {
    return null;
  }

  return (
    <section className="ring-border flex flex-col gap-4 rounded-2xl p-5 ring-1 ring-inset sm:p-6">
      <h2 className="text-xl font-semibold tracking-tight">
        {t("Meetings on {day}", {
          day: format.dateTime(new Date(first.startsAt), {
            day: "numeric",
            month: "long",
            timeZone: first.timeZone,
            weekday: "long",
          }),
        })}
      </h2>
      <ListGroup>
        {ordered.map(({ child, deliveryId, startsAt, teacher, timeZone }) => (
          <ListRow className="items-center" key={deliveryId}>
            <ListRowContent>
              <ListRowTitle>{teacher}</ListRowTitle>
              <ListRowDescription>{child}</ListRowDescription>
            </ListRowContent>
            <ListRowTrailing>
              {format.dateTime(new Date(startsAt), {
                hour: "numeric",
                minute: "2-digit",
                timeZone,
              })}
            </ListRowTrailing>
          </ListRow>
        ))}
      </ListGroup>
      <EnterButton
        busy={pending}
        className="self-start"
        enter="off"
        onClick={() =>
          change(() =>
            bookTogetherAction({
              deliveryId: first.deliveryId,
              others: rest.map(({ deliveryId, slotId }) => ({ deliveryId, slotId })),
              slotId: first.slotId,
            }),
          )
        }
        size="lg"
      >
        {t({
          description: "[button] Takes every suggested time for a family's meetings.",
          message: "Book them all",
        })}
      </EnterButton>
    </section>
  );
}
