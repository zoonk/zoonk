"use client";

import { ChoicePicker } from "@zoonk/learn/_components/choice-picker";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowLeading,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { SelectRowButton } from "@zoonk/learn/_components/select-row";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Face } from "../class/face";
import { seatNewcomerAction } from "./newcomer-actions";

type Classmate = { enrollmentId: string; name: { full: string; initials: string; short: string } };

/** Who sits beside someone new and knows the room. */
export function SeatBeside({
  beside,
  classmates,
  enrollmentId,
}: {
  beside: Classmate | null;
  classmates: readonly Classmate[];
  enrollmentId: string;
}) {
  const t = useExtracted();
  const title = t("Who sits beside them?");

  return (
    <ChoicePicker
      current={beside?.enrollmentId ?? null}
      onPick={(besideId) => seatNewcomerAction({ besideId, enrollmentId })}
      renderChoices={({ pending, pick }) => (
        <ListGroup>
          {classmates.map(({ enrollmentId: id, name }) => (
            <ListRowButton chevron={false} disabled={pending} key={id} onClick={() => pick(id)}>
              <ListRowLeading>
                <Face initials={name.initials} />
              </ListRowLeading>
              <ListRowContent>
                <ListRowTitle>{name.full}</ListRowTitle>
              </ListRowContent>
              {id === beside?.enrollmentId && <DoneMark className="self-center" />}
            </ListRowButton>
          ))}
        </ListGroup>
      )}
      title={title}
      trigger={
        <SelectRowButton
          icon={<UsersIcon />}
          label={title}
          shown={beside?.name.short ?? t("Choose")}
        />
      }
    >
      {null}
    </ChoicePicker>
  );
}
