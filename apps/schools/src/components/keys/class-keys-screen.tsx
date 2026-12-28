"use client";

import {
  emailClassAction,
  makeClassCardsAction,
  openClassCodeAction,
  openClassPicturesAction,
} from "@/lib/keys-actions";
import { useChange } from "@/lib/use-change";
import { type seeClassKeys } from "@zoonk/core/schools/keys/class-keys";
import { showCode } from "@zoonk/core/schools/keys/key-code";
import { type KeyPicture } from "@zoonk/core/schools/keys/key-pictures";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowDescription,
  ListRowLeading,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type CardToPrint } from "@zoonk/print/print-cards";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { SendIcon } from "@zoonk/ui/components/send-icon";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { SCHOOLS_URL } from "@zoonk/utils/url";
import {
  CircleAlertIcon,
  EyeIcon,
  EyeOffIcon,
  MailIcon,
  PrinterIcon,
  RefreshCwIcon,
} from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { CardsToPrint } from "../invite/invitation-cards";
import { KeyPictureArt, usePictureNames } from "./key-picture";
import { StudentKeysSheet } from "./student-keys-sheet";

export type SeenClassKeys = z.output<typeof seeClassKeys.output>;
type Student = SeenClassKeys["students"][number];
type ClassPictures = { enrollmentId: string; pictures: KeyPicture[] }[];
/** As somebody types it, or writes it on a board. */
const EMAIL_ADDRESS = `${new URL(SCHOOLS_URL).host}/email`;

type MadeCard = { code: string; link: string; name: string; number: number | null };

function useToCard() {
  const locale = useAppLocale();

  return ({ code, link, name, number }: MadeCard): CardToPrint => ({
    code: showCode(code),
    detail: number === null ? undefined : String(number),
    name,
    // After the `#`, so no server ever writes down what opens a child's account. In the language it's printed in,
    // whatever the phone that scans it speaks.
    scans: `${location.origin}/${locale}/card#${link}`,
  });
}

/** What goes on the board. The first time, one press makes it. */
function ClassCode({
  classId,
  code,
  letsBackIn,
}: {
  classId: string;
  code: string | null;
  /** Several can't get in, which is what somebody guessing does, and a new code ends it for all of them. */
  letsBackIn: boolean;
}) {
  const t = useExtracted();
  const router = useRouter();
  const { change, pending } = useChange();

  const open = (isNew: boolean) =>
    change(() => openClassCodeAction({ classId, isNew }), { onDone: () => router.refresh() });

  return code ? (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-muted-foreground text-sm">{t("Write this on the board")}</h2>
        <p className="font-mono text-5xl font-semibold tracking-wide sm:text-6xl">
          {showCode(code)}
        </p>
      </div>
      <Button
        busy={pending}
        icon={<RefreshCwIcon aria-hidden="true" />}
        onClick={() => open(true)}
        type="button"
        variant="outline"
      >
        {letsBackIn ? t("New code, and let everyone in") : t("New code")}
      </Button>
    </div>
  ) : (
    <Button
      busy={pending}
      className="self-start"
      onClick={() => open(false)}
      size="lg"
      type="button"
      variant="outline"
    >
      {letsBackIn ? t("New code, and let everyone in") : t("Make a code for the board")}
    </Button>
  );
}

/** Where whoever has an email of their own logs in, with nothing to hand out. */
function EmailWay({ classId, isPrimary }: { classId: string; isPrimary: boolean }) {
  const t = useExtracted();
  const { change, pending } = useChange({ justSent: t("They got it a few minutes ago.") });

  const send = () =>
    change(() => emailClassAction({ classId }), {
      onDone: ({ students }) =>
        showSuccessToast(
          t("{count, plural, one {Sent to # student} other {Sent to # students}}", {
            count: students,
          }),
        ),
    });

  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-muted-foreground text-sm">{t("With their own email")}</h2>
        <p className="font-mono text-xl font-semibold wrap-anywhere sm:text-2xl">{EMAIL_ADDRESS}</p>
      </div>
      <Button
        busy={pending}
        icon={<SendIcon aria-hidden="true" />}
        onClick={send}
        size={isPrimary ? "lg" : undefined}
        type="button"
        variant={isPrimary ? "default" : "outline"}
      >
        {t("Email them the link")}
      </Button>
    </div>
  );
}

/** Small enough for a row, and named for whoever can't see them. */
function ChildPictures({ pictures }: { pictures: readonly KeyPicture[] }) {
  const names = usePictureNames();

  return (
    <span className="flex shrink-0 items-center gap-2">
      <span className="sr-only">{pictures.map((name) => names[name]).join(", ")}</span>
      {pictures.map((name, index) => (
        // oxlint-disable-next-line react/no-array-index-key -- The same picture can come twice.
        <KeyPictureArt className="size-7" key={index} name={name} />
      ))}
    </span>
  );
}

function StudentRow({
  onOpen,
  pictures,
  showsEmail,
  student,
}: {
  onOpen: () => void;
  pictures: readonly KeyPicture[];
  /** They have an email of their own, and somebody else in the class doesn't. */
  showsEmail: boolean;
  student: Student;
}) {
  const t = useExtracted();
  const { isLockedOut, name, number } = student;

  return (
    <ListRowButton onClick={onOpen}>
      <ListRowLeading className="w-7 justify-center font-mono text-sm tabular-nums">
        {number}
      </ListRowLeading>
      <ListRowContent className={isLockedOut ? "py-2.5" : undefined}>
        <ListRowTitle>{name}</ListRowTitle>
        {isLockedOut && (
          <ListRowDescription className="text-warning-text flex items-center gap-1.5">
            <CircleAlertIcon aria-hidden="true" className="size-4 shrink-0" />
            {t("Can’t get in. Open to help")}
          </ListRowDescription>
        )}
      </ListRowContent>
      {pictures.length > 0 && <ChildPictures pictures={pictures} />}
      {showsEmail && (
        <ListRowTrailing>
          <MailIcon aria-hidden="true" className="size-4" />
          <span className="sr-only">{t("Has their own email")}</span>
        </ListRowTrailing>
      )}
    </ListRowButton>
  );
}

export function ClassKeysScreen({ classId, keys }: { classId: string; keys: SeenClassKeys }) {
  const t = useExtracted();
  const router = useRouter();
  const toCard = useToCard();
  const { change: makeCards, pending: isMakingCards } = useChange();
  const { change: findPictures, pending: isFindingPictures } = useChange();
  const [openedId, setOpenedId] = useState<string | null>(null);
  const [pictures, setPictures] = useState<ClassPictures>([]);
  const [printing, setPrinting] = useState<CardToPrint[] | null>(null);
  const { className, code, school, students } = keys;
  const opened = students.find(({ enrollmentId }) => enrollmentId === openedId);
  const lockedOut = students.filter(({ isLockedOut }) => isLockedOut);
  const others = students.filter(({ isLockedOut }) => !isLockedOut);

  const byEmail = students.filter(({ hasEmail }) => hasEmail);
  const haveAllEmails = students.length > 0 && byEmail.length === students.length;

  /** Whoever has an email needs no card, and gets one from their own row. */
  const needCards = new Set(
    students.flatMap(({ enrollmentId, hasEmail }) => (hasEmail ? [] : [enrollmentId])),
  );

  const printAll = () =>
    makeCards(() => makeClassCardsAction({ classId }), {
      onDone: ({ cards }) =>
        setPrinting(
          cards
            .filter(({ enrollmentId }) => needCards.has(enrollmentId))
            .map((card) => toCard(card)),
        ),
    });

  const showPictures = () =>
    findPictures(() => openClassPicturesAction({ classId }), {
      onDone: (data) => setPictures(data.students),
    });

  const hasPictures = students.some(({ way }) => way === "pictures");

  return (
    <>
      {(!haveAllEmails || code) && (
        <ClassCode classId={classId} code={code} letsBackIn={lockedOut.length > 1} />
      )}
      {byEmail.length > 0 && <EmailWay classId={classId} isPrimary={haveAllEmails} />}
      <ListGroup>
        {[...lockedOut, ...others].map((student) => (
          <StudentRow
            key={student.enrollmentId}
            onOpen={() => setOpenedId(student.enrollmentId)}
            pictures={
              pictures.find(({ enrollmentId }) => enrollmentId === student.enrollmentId)
                ?.pictures ?? []
            }
            showsEmail={student.hasEmail && !haveAllEmails}
            student={student}
          />
        ))}
      </ListGroup>
      {!haveAllEmails && (
        <BottomBar>
          <BottomBarActions
            secondary={
              hasPictures && (
                <Button
                  aria-pressed={pictures.length > 0}
                  busy={isFindingPictures}
                  icon={
                    pictures.length > 0 ? (
                      <EyeOffIcon aria-hidden="true" />
                    ) : (
                      <EyeIcon aria-hidden="true" />
                    )
                  }
                  onClick={() => (pictures.length > 0 ? setPictures([]) : showPictures())}
                  size="lg"
                  type="button"
                  variant="outline"
                >
                  {pictures.length > 0 ? t("Hide their pictures") : t("Show their pictures")}
                </Button>
              )
            }
          >
            <Button
              busy={isMakingCards}
              icon={<PrinterIcon aria-hidden="true" />}
              onClick={printAll}
              size="lg"
              type="button"
            >
              {t("Print their cards")}
            </Button>
          </BottomBarActions>
        </BottomBar>
      )}
      {opened && (
        <StudentKeysSheet
          onClose={() => {
            setOpenedId(null);
            setPictures([]);
            router.refresh();
          }}
          onPrint={(card) => setPrinting([toCard(card)])}
          student={opened}
        />
      )}
      <CardsToPrint
        cards={printing}
        onDone={() => setPrinting(null)}
        school={school}
        title={className}
      />
    </>
  );
}
