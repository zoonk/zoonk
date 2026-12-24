"use client";

import { useChange } from "@/components/use-change";
import { readCertificatePhotoAction, sendCertificateAction } from "@/lib/actions/proof-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type CertificateReading } from "@zoonk/core/teams/proof/certificate-reading";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { TaskHeaderTitle } from "@zoonk/learn/_components/task-header";
import { TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { CertificateFields, type Said, isComplete, toKept } from "./certificate-fields";
import { type Photo, PhotoField } from "./photo-field";

const NOTHING_SAID: Said = { doneOn: "", givenBy: "", title: "", validUntil: "" };

/** What they typed stays. Only what's still empty is filled in. */
function fillIn(said: Said, read: CertificateReading["said"]): Said {
  return {
    doneOn: said.doneOn || (read.doneOn ?? ""),
    givenBy: said.givenBy || (read.givenBy ?? ""),
    title: said.title || (read.title ?? ""),
    validUntil: said.validUntil || (read.validUntil ?? ""),
  };
}

/** Without what another photo said, unless they put it right by hand. */
function takeOut(said: Said, read: Said): Said {
  return {
    doneOn: said.doneOn === read.doneOn ? "" : said.doneOn,
    givenBy: said.givenBy === read.givenBy ? "" : said.givenBy,
    title: said.title === read.title ? "" : said.title,
    validUntil: said.validUntil === read.validUntil ? "" : said.validUntil,
  };
}

/** Reads the photo while they look at it. It never says a certificate is good: it copies, and asks about the name. */
function useReading({
  company,
  onRead,
  said,
}: {
  company: string;
  onRead: (said: Said) => void;
  said: Said;
}) {
  const t = useExtracted();
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const typed = useRef(said);
  const last = useRef({ said: NOTHING_SAID, url: "" });

  useEffect(() => {
    typed.current = said;
  }, [said]);

  const toNote = ({ otherName, subject }: CertificateReading): string | null => {
    if (subject === "other") {
      return t({
        description: "Somebody sent a photo that isn't of a certificate.",
        message: "This doesn’t look like a certificate. Send another photo if it isn’t.",
      });
    }

    if (subject === "unreadable") {
      return t({
        description: "The words on the photo of a certificate can't be read.",
        message: "We couldn’t read it. Take it again closer, or type what it says.",
      });
    }

    return otherName
      ? t({
          description:
            "The name on a certificate isn't the name of whoever sends it. {name} is what the paper says.",
          message: "The name on it is {name}. Check that it’s yours.",
          values: { name: otherName },
        })
      : null;
  };

  const read = async (url: string) => {
    onRead(takeOut(typed.current, last.current.said));
    last.current = { said: NOTHING_SAID, url };
    setNote(null);
    setReading(true);
    const { data: answer, error } = await safeAsync(() => readCertificatePhotoAction(company, url));

    // They took another one while this was read.
    if (last.current.url !== url) {
      return;
    }

    setReading(false);

    // Nothing is lost: the fields are there to type.
    if (error || answer.status !== "ready") {
      return;
    }

    last.current.said = fillIn(NOTHING_SAID, answer.data.said);
    setNote(toNote(answer.data));
    onRead(fillIn(typed.current, answer.data.said));
  };

  return { note, read, reading };
}

/** A certificate from another school: its photo, and what it says beside it to type or fix. */
export function AddCertificate({ company }: { company: string }) {
  const t = useExtracted();
  const router = useRouter();
  const today = useIsoToday();
  const { change, pending } = useChange();
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [said, setSaid] = useState(NOTHING_SAID);
  const { note, read, reading } = useReading({ company, onRead: setSaid, said });
  const mine = getCompanyPath(company, "/courses/certificates");

  const send = (url: string) =>
    change(() => sendCertificateAction({ company, input: { said: toKept(said), url } }), {
      onReady: () => router.push(mine),
      refusals: {
        alreadySent: t({
          description: "Somebody sent the photo of a certificate they had sent before.",
          message: "You sent this photo before.",
        }),
        notYet: t({
          description: "Somebody recorded a training with a day in the future.",
          message: "That day hasn’t come yet.",
        }),
        tooMany: t({
          description: "Somebody sent many certificates that nobody has checked yet.",
          message: "Your company still has 20 of yours to check. Send more after that.",
        }),
      },
    });

  return (
    <TaskFrame
      exitHref={mine}
      footer={
        <EnterButton
          busy={pending}
          disabled={!photo || !isComplete(said, today)}
          onClick={() => photo && send(photo.url)}
        >
          <TaskActionLabel>
            {t({
              description: "A button. Sends a certificate for the company to check.",
              message: "Add it",
            })}
          </TaskActionLabel>
        </EnterButton>
      }
      headerTitle={
        <TaskHeaderTitle
          title={t({
            description: "Title of a page to send a certificate from another school.",
            message: "Your certificate",
          })}
        />
      }
    >
      <PhotoField
        company={company}
        onChange={(sent) => {
          setPhoto(sent);
          void read(sent.url);
        }}
        photo={photo}
        whose="person"
      >
        {photo
          ? t({
              description: "A button. Takes the photo of a certificate again.",
              message: "Another photo",
            })
          : t({
              description: "Describes the photo of a certificate for people who can't see it.",
              message: "Photo of the certificate",
            })}
      </PhotoField>
      <div aria-live="polite" className="empty:hidden">
        {reading && (
          <p className="text-muted-foreground flex items-center gap-2 text-sm">
            <Spinner aria-hidden="true" className="size-4" />
            {t({
              description: "While the words on a certificate's photo are being read.",
              message: "Reading it…",
            })}
          </p>
        )}
        {note && <p className="text-sm font-medium">{note}</p>}
      </div>
      <CertificateFields onChange={setSaid} said={said} today={today} />
      <p className="text-muted-foreground text-sm">
        {t({
          description: "Under a certificate somebody is sending to their company.",
          message: "It counts once somebody at your company checks it.",
        })}
      </p>
    </TaskFrame>
  );
}
