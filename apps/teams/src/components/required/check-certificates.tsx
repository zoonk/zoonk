"use client";

import { useChange } from "@/components/use-change";
import { answerCertificateAction } from "@/lib/actions/proof-actions";
import { type listSentCertificates } from "@zoonk/core/teams/proof/sent-certificates";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { PersonFace } from "@zoonk/learn/_components/person-face";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { FileIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useCallback, useId, useState } from "react";
import { type z } from "zod";
import { CertificateFields, type Said, isComplete, toKept } from "./certificate-fields";

type Sent = z.output<typeof listSentCertificates.output>[number];
type Training = { id: string; title: string };

/** Without a picture to show, a PDF's or one that didn't load, it's the certificate's name and the way in. */
function SentPhoto({
  isPicture,
  photo,
  title,
}: Pick<Sent, "isPicture" | "title"> & { photo: string }) {
  const t = useExtracted();
  const [hasFailed, setHasFailed] = useState(false);

  // It can fail before the page wakes up, when nobody is listening yet.
  const checkLoaded = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth === 0) {
      setHasFailed(true);
    }
  }, []);

  return (
    <a
      className="border-border bg-muted flex h-64 items-center justify-center overflow-hidden rounded-xl border text-sm"
      href={photo}
      rel="noreferrer"
      target="_blank"
    >
      {isPicture && !hasFailed ? (
        // oxlint-disable-next-line nextjs/no-img-element -- Only this address gives it, to whoever may see it.
        <img
          alt={t({
            description: "Describes the photo of a certificate for people who can't see it.",
            message: "Photo of the certificate",
          })}
          className="size-full object-contain"
          onError={() => setHasFailed(true)}
          ref={checkLoaded}
          src={photo}
        />
      ) : (
        <span className="flex size-full flex-col items-center justify-center gap-1.5 px-6 text-center">
          <FileIcon aria-hidden="true" className="text-muted-foreground size-5" />
          <span className="font-medium">{title}</span>
          <span className="soft-link text-muted-foreground">
            {t({ description: "Opens the file of a certificate.", message: "Open the file" })}
          </span>
        </span>
      )}
    </a>
  );
}

function SentCertificate({
  company,
  sent,
  today,
  trainings,
}: {
  company: string;
  sent: Sent;
  today: string;
  trainings: readonly Training[];
}) {
  const t = useExtracted();
  const id = useId();
  const accepting = useChange();
  const declining = useChange();
  const [trainingId, setTrainingId] = useState("");

  const [said, setSaid] = useState<Said>({
    doneOn: sent.doneOn,
    givenBy: sent.givenBy ?? "",
    title: sent.title,
    validUntil: sent.validUntil ?? "",
  });

  const photo = `/api/proof-files/sent/${sent.id}?${new URLSearchParams({ company })}`;

  const answer = (counts: boolean) =>
    (counts ? accepting : declining).change(
      () =>
        answerCertificateAction({
          company,
          input: {
            certificateId: sent.id,
            counts: counts ? { said: toKept(said), trainingId: trainingId || null } : null,
          },
        }),
      {
        refusals: {
          alreadyAnswered: t({
            description: "Somebody answered about a certificate that another person answered.",
            message: "Somebody answered this one a moment ago.",
          }),
        },
      },
    );

  const onlyKeep = t({
    description:
      "A choice for a certificate that no course of the company answers: it's only kept.",
    message: "None of our courses, only keep it",
  });

  return (
    <>
      <section className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-10">
        <SentPhoto isPicture={sent.isPicture} photo={photo} title={sent.title} />
        <div className="flex flex-col gap-5">
          <h2 className="flex items-center gap-3 font-semibold">
            <PersonFace isNamed person={sent.person} />
            {sent.person.name}
          </h2>
          <CertificateFields onChange={setSaid} said={said} today={today} />
          <Field>
            <FieldLabel htmlFor={id}>
              {t({
                description:
                  "Label over the company's courses, to pick the one a certificate from another school stands for.",
                message: "It counts for",
              })}
            </FieldLabel>
            <NativeSelect
              id={id}
              onChange={(event) => setTrainingId(event.target.value)}
              value={trainingId}
              wrappingValue={trainings.find((kept) => kept.id === trainingId)?.title ?? onlyKeep}
            >
              <NativeSelectOption value="">{onlyKeep}</NativeSelectOption>
              {trainings.map((training) => (
                <NativeSelectOption key={training.id} value={training.id}>
                  {training.title}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        </div>
      </section>
      <BottomBar>
        <BottomBarActions
          secondary={
            <Button
              busy={declining.pending}
              disabled={accepting.pending}
              onClick={() => answer(false)}
              variant="outline"
            >
              {t({
                description:
                  "A button. Turns down a certificate somebody sent from another school. Its photo is deleted.",
                message: "It doesn’t count",
              })}
            </Button>
          }
        >
          <EnterButton
            busy={accepting.pending}
            disabled={declining.pending || !isComplete(said, today)}
            onClick={() => answer(true)}
          >
            {t({
              description: "A button. Accepts a certificate somebody sent from another school.",
              message: "It’s good",
            })}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

/**
 * None counts before somebody here says so. One from today where they work may be from tomorrow here, and
 * sending it already checked that day.
 */
export function CheckCertificates({
  company,
  sent,
  today,
  trainings,
}: {
  company: string;
  sent: Sent[];
  today: string;
  trainings: readonly Training[];
}) {
  const [first] = sent;

  return (
    first && (
      <SentCertificate
        company={company}
        key={first.id}
        sent={first}
        today={first.doneOn > today ? first.doneOn : today}
        trainings={trainings}
      />
    )
  );
}
