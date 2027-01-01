"use client";

import { joinPeopleAction, splitPeopleAction } from "@/lib/people-actions";
import { useChange } from "@/lib/use-change";
import { type SeenPerson } from "@zoonk/core/schools/people/see-person";
import {
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { MergeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StudentNameField } from "./student-name-field";
import { useFoundStudents } from "./use-found-students";
import { usePersonReasons } from "./use-person-reasons";

function FindTwin({
  disabled,
  onPick,
  person,
}: {
  disabled: boolean;
  onPick: (otherId: string, name: string) => void;
  person: SeenPerson;
}) {
  const [query, setQuery] = useState("");
  const found = useFoundStudents({ query, schoolId: person.schoolId });

  return (
    <div className="flex min-h-64 flex-col gap-3">
      <StudentNameField onChange={setQuery} value={query} />
      <ListGroup>
        {found
          .filter(({ id }) => id !== person.id)
          .map(({ about, id, name }) => (
            <ListRowButton
              chevron={false}
              disabled={disabled}
              key={id}
              onClick={() => onPick(id, name)}
            >
              <ListRowContent>
                <ListRowTitle>{name}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{about}</ListRowTrailing>
            </ListRowButton>
          ))}
      </ListGroup>
    </div>
  );
}

/** Two records of one child, joined by whoever knows them, and taken apart the same way. */
export function SamePerson({ person }: { person: SeenPerson }) {
  const t = useExtracted();
  const { change, pending } = useChange(usePersonReasons());
  const [isOpen, setIsOpen] = useState(false);

  const split = (otherId: string) =>
    change(() => splitPeopleAction({ otherId, personId: person.id }), {
      onDone: () => showSuccessToast(t("Two people again")),
    });

  const join = (otherId: string, name: string) =>
    change(() => joinPeopleAction({ otherId, personId: person.id }), {
      onDone: () => {
        setIsOpen(false);

        showSuccessToast(t("{name} is now one person", { name }), {
          label: t("Undo"),
          onClick: () => split(otherId),
        });
      },
    });

  return (
    <PageSection>
      {person.joined.length > 0 && (
        <>
          <PageSectionTitle>{t("Also known here as")}</PageSectionTitle>
          <ListGroup>
            {person.joined.map(({ id, name }) => (
              <ListRow className="items-center" key={id}>
                <ListRowContent>
                  <ListRowTitle>{name}</ListRowTitle>
                </ListRowContent>
                <Button
                  aria-label={t("{name} is someone else", { name })}
                  disabled={pending}
                  onClick={() => split(id)}
                  edge="end"
                  size="sm"
                  variant="ghost"
                >
                  {t("Someone else")}
                </Button>
              </ListRow>
            ))}
          </ListGroup>
        </>
      )}
      <ListGroup>
        <ListRowButton onClick={() => setIsOpen(true)}>
          <ListRowIcon>
            <MergeIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>
              {t({
                description:
                  "Someone was added to a school twice. Opens a search for their other entry, to make them one.",
                message: "Join with a duplicate",
              })}
            </ListRowTitle>
          </ListRowContent>
        </ListRowButton>
      </ListGroup>
      <Drawer onOpenChange={setIsOpen} open={isOpen}>
        <DrawerPopup>
          <DrawerHeader closeLabel={t("Close")}>
            <DrawerTitle>{t("Who else is {name}?", { name: person.givenName })}</DrawerTitle>
          </DrawerHeader>
          <DrawerContent className="pt-2">
            <FindTwin disabled={pending} onPick={join} person={person} />
          </DrawerContent>
        </DrawerPopup>
      </Drawer>
    </PageSection>
  );
}
