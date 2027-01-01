"use client";

import { type SeenImport } from "@zoonk/core/schools/imports/see-import";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useFormatIsoDate } from "@zoonk/learn/_utils/iso-date";
import { useExtracted } from "next-intl";
import { type Asking, ListChoices, ListQuestion } from "./list-question";

type Doubt = SeenImport["doubts"]["samePerson"][number];

function useFacts() {
  const t = useExtracted();
  const formatDate = useFormatIsoDate();

  return ({ birthDate, classes, isHere }: Doubt["people"][number]) =>
    [
      ...classes,
      birthDate && formatDate(birthDate, "row", { year: "always" }),
      isHere &&
        t({
          description:
            "Beside someone the school already had, next to someone in the new list who may be them.",
          message: "already here",
        }),
    ]
      .filter(Boolean)
      .join(", ");
}

/** Never joined on a name alone: only someone who knows them can say. */
export function SamePersonDoubt({
  asking,
  doubt: { id, people },
}: {
  asking: Asking;
  doubt: Doubt;
}) {
  const t = useExtracted();
  const toFacts = useFacts();

  return (
    <ListQuestion asking={asking} title={t("Are these the same person?")}>
      <div className="flex flex-col gap-8">
        <ListGroup>
          {people.map((person, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- Two lines can say the very same.
            <ListRow key={index}>
              <ListRowContent>
                <ListRowTitle>{person.name}</ListRowTitle>
                <ListRowDescription className="empty:hidden">{toFacts(person)}</ListRowDescription>
              </ListRowContent>
            </ListRow>
          ))}
        </ListGroup>
        <ListChoices
          asking={asking}
          choices={[
            {
              answers: { samePerson: { [id]: true } },
              label: t({
                description: "[pass-option] An answer to a question on the screen.",
                message: "Yes",
              }),
            },
            {
              answers: { samePerson: { [id]: false } },
              label: t({
                description: "[pass-option] An answer to a question on the screen.",
                message: "No",
              }),
            },
          ]}
        />
      </div>
    </ListQuestion>
  );
}
