"use client";

import { useChange } from "@/components/use-change";
import { answerCertificateAction } from "@/lib/actions/proof-actions";
import { type listSentCertificates } from "@zoonk/core/teams/proof/sent-certificates";
import { Button } from "@zoonk/ui/components/button";
import { Field, FieldLabel } from "@zoonk/ui/components/field";
import { NativeSelect, NativeSelectOption } from "@zoonk/ui/components/native-select";
import { PersonAvatar } from "@zoonk/ui/components/person-avatar";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type z } from "zod";
import { CertificateFields, type Said, isComplete, toKept } from "./certificate-fields";

type Sent = z.output<typeof listSentCertificates.output>[number];
type Training = { id: string; title: string };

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
  const { change, pending } = useChange();
  const [trainingId, setTrainingId] = useState("");

  const [said, setSaid] = useState<Said>({
    doneOn: sent.doneOn,
    givenBy: sent.givenBy ?? "",
    title: sent.title,
    validUntil: sent.validUntil ?? "",
  });

  const photo = `/api/proof-files/sent/${sent.id}?${new URLSearchParams({ company })}`;

  const answer = (counts: boolean) =>
    change(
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

  return (
    <section className="grid gap-6 lg:grid-cols-[20rem_minmax(0,1fr)] lg:gap-10">
      <a
        className="border-border bg-muted flex h-64 items-center justify-center overflow-hidden rounded-2xl border text-sm font-medium"
        href={photo}
        rel="noreferrer"
        target="_blank"
      >
        {/* A PDF has no picture, so its words show and it opens beside. */}
        <object
          aria-label={t({
            description: "Describes the photo of a certificate for people who can't see it.",
            message: "Photo of the certificate",
          })}
          className="pointer-events-none size-full object-contain"
          data={photo}
        >
          {t({ description: "Opens the photo of a certificate.", message: "Open the photo" })}
        </object>
      </a>
      <div className="flex flex-col gap-5">
        <h2 className="flex items-center gap-3 font-semibold">
          <PersonAvatar person={sent.person} />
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
          >
            <NativeSelectOption value="">
              {t({
                description:
                  "A choice for a certificate that no course of the company answers: it's only kept.",
                message: "None of our courses, only keep it",
              })}
            </NativeSelectOption>
            {trainings.map((training) => (
              <NativeSelectOption key={training.id} value={training.id}>
                {training.title}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Field>
        <div className="flex gap-2">
          <Button
            busy={pending}
            disabled={!isComplete(said, today)}
            onClick={() => answer(true)}
            size="lg"
          >
            {t({
              description: "[button] Accepts a certificate somebody sent from another school.",
              message: "It’s good",
            })}
          </Button>
          <Button disabled={pending} onClick={() => answer(false)} size="lg" variant="outline">
            {t({
              description:
                "[button] Turns down a certificate somebody sent from another school. Its photo is deleted.",
              message: "It doesn’t count",
            })}
          </Button>
        </div>
      </div>
    </section>
  );
}

/** Each certificate people sent, beside its photo. None counts before somebody here says so. */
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
  return (
    <div className="flex flex-col gap-14">
      {sent.map((certificate) => (
        <SentCertificate
          company={company}
          key={certificate.id}
          sent={certificate}
          today={today}
          trainings={trainings}
        />
      ))}
    </div>
  );
}
