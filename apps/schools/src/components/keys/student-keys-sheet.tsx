"use client";

import { type SeenClassKeys } from "@/components/keys/class-keys-screen";
import { openStudentCardAction, openStudentPicturesAction } from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { type KeyPicture } from "@zoonk/core/schools/keys/key-pictures";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { Button } from "@zoonk/ui/components/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerPopup,
  DrawerTitle,
} from "@zoonk/ui/components/drawer";
import { IdCardIcon, type LucideIcon, RefreshCwIcon, SearchXIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StudentNumber } from "../class/student-number";
import { KeyPictureArt, usePictureNames } from "./key-picture";

type Student = SeenClassKeys["students"][number];

type MadeCard = Extract<
  Awaited<ReturnType<typeof openStudentCardAction>>,
  { status: "ready" }
>["data"];

/** The four, in order, only once somebody asks: this page may be on the room's wall. */
function Pictures({ onOpen, pictures }: { onOpen: () => void; pictures: KeyPicture[] | null }) {
  const t = useExtracted();
  const names = usePictureNames();

  return pictures ? (
    <ol className="grid grid-cols-4 gap-2">
      {pictures.map((name, index) => (
        <li
          className="bg-muted/60 flex aspect-square items-center justify-center rounded-2xl"
          // oxlint-disable-next-line react/no-array-index-key -- The same picture can come twice.
          key={index}
        >
          <KeyPictureArt className="size-3/5" name={name} />
          <span className="sr-only">{names[name]}</span>
        </li>
      ))}
    </ol>
  ) : (
    <Button onClick={onOpen} size="lg" type="button" variant="outline">
      {t("Show their pictures")}
    </Button>
  );
}

function WayRow({
  disabled,
  icon: Icon,
  label,
  onClick,
}: {
  disabled: boolean;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <ListRowButton chevron={false} disabled={disabled} onClick={onClick}>
      <ListRowIcon>
        <Icon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{label}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

/** One child's ways in: their pictures again, their card again, or new ones. */
export function StudentKeysSheet({
  onClose,
  onPrint,
  student,
}: {
  onClose: () => void;
  onPrint: (made: MadeCard) => void;
  student: Student;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [pictures, setPictures] = useState<KeyPicture[] | null>(null);
  const { emails, enrollmentId, name, number, way } = student;

  const openPictures = (isNew: boolean) =>
    change(() => openStudentPicturesAction({ enrollmentId, isNew }), {
      onDone: (data) => setPictures(data.pictures),
    });

  const openCard = (isLost: boolean) =>
    change(() => openStudentCardAction({ enrollmentId, isLost }), { onDone: onPrint });

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <DrawerHeader closeLabel={t("Close")}>
          <DrawerTitle>
            {number !== null && <StudentNumber number={number} />}
            {name}
          </DrawerTitle>
        </DrawerHeader>
        <DrawerContent className="flex flex-col gap-5 pt-2">
          {emails.length > 0 && (
            <p className="text-muted-foreground wrap-anywhere">{emails.join(", ")}</p>
          )}
          {way === "pictures" && (
            <Pictures onOpen={() => openPictures(false)} pictures={pictures} />
          )}
          <ListGroup aria-busy={pending}>
            {way === "pictures" && (
              <WayRow
                disabled={pending}
                icon={RefreshCwIcon}
                label={t("Give them new pictures")}
                onClick={() => openPictures(true)}
              />
            )}
            <WayRow
              disabled={pending}
              icon={IdCardIcon}
              label={t("Print their card")}
              onClick={() => openCard(false)}
            />
            <WayRow
              disabled={pending}
              icon={SearchXIcon}
              label={t("They lost it: cancel it and print another")}
              onClick={() => openCard(true)}
            />
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}
