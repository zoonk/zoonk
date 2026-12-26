"use client";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { useDayWords } from "@/components/given/day";
import { GivenIcon } from "@/components/given/given-icon";
import { useGivenTitle } from "@/components/given/given-title";
import { useChange } from "@/components/use-change";
import { deleteRecordsAction } from "@/lib/actions/data-actions";
import { getCertificatePath, getProofPhotoPath } from "@/lib/required-paths";
import { type seeWhoLeft } from "@zoonk/core/teams/people/see-who-left";
import {
  LIST_ROW_INTERACTIVE_CLASS,
  ListGroup,
  ListRow,
  ListRowButton,
  ListRowChevronSpace,
  ListRowContent,
  ListRowDescription,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { Button } from "@zoonk/ui/components/button";
import { RowChevron } from "@zoonk/ui/components/row-chevron";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { AwardIcon, DownloadIcon, Trash2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type z } from "zod";
import { useBringBack } from "./use-bring-back";

type LeftPerson = z.output<typeof seeWhoLeft.output>;
type KeptRecord = LeftPerson["records"][number];

export function LetBackIn({
  company,
  person,
}: {
  company: string;
  person: Pick<LeftPerson, "id" | "name">;
}) {
  const t = useExtracted();
  const { bringBack, pending } = useBringBack(company);

  return (
    <Button busy={pending} onClick={() => bringBack(person)} size="bar" variant="outline">
      {t({
        description: "A button. Puts somebody who left a company back in it.",
        message: "Let back in",
      })}
    </Button>
  );
}

function RecordRow({
  company,
  hasLinks,
  record: { askedUntil, code, doneOn, hasFile, id, title },
  today,
}: {
  company: string;
  hasLinks: boolean;
  record: KeptRecord;
  today: Date;
}) {
  const t = useExtracted();
  const words = useDayWords(today);

  const row = (
    <>
      <ListRowIcon>
        <AwardIcon aria-hidden="true" />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{title}</ListRowTitle>
        {askedUntil && (
          <ListRowDescription>
            {t({
              description:
                "Under a record of somebody's training: a law asks the company to keep it. {day} is a date.",
              message: "The law asks for it until {day}",
              values: { day: words(askedUntil, "sentence") },
            })}
          </ListRowDescription>
        )}
      </ListRowContent>
      <ListRowTrailing>{words(doneOn)}</ListRowTrailing>
    </>
  );

  if (code) {
    return <ListRowLink href={getCertificatePath(code)}>{row}</ListRowLink>;
  }

  return hasFile ? (
    <a
      className={LIST_ROW_INTERACTIVE_CLASS}
      href={getProofPhotoPath({ company, proofId: id })}
      rel="noreferrer"
      target="_blank"
    >
      {row}
      <RowChevron />
    </a>
  ) : (
    <ListRow>
      {row}
      {hasLinks && <ListRowChevronSpace />}
    </ListRow>
  );
}

function DeleteRecords({
  company,
  downloadHref,
  person: { finished, id, name, records },
}: {
  company: string;
  downloadHref: string;
  person: LeftPerson;
}) {
  const t = useExtracted();
  const { change, pending } = useChange();
  const [isAsking, setIsAsking] = useState(false);

  const stay = records.filter(({ askedUntil }) => askedUntil).length;
  const going = records.length - stay;

  if (going + finished.length === 0) {
    return null;
  }

  return (
    <>
      <ListRowButton chevron={false} onClick={() => setIsAsking(true)}>
        <ListRowIcon>
          <Trash2Icon aria-hidden="true" />
        </ListRowIcon>
        <ListRowContent>
          <ListRowTitle>{t("Delete their records")}</ListRowTitle>
        </ListRowContent>
      </ListRowButton>
      {isAsking && (
        <ConfirmDialog
          action={t("Delete")}
          busy={pending}
          description={
            stay > 0
              ? t({
                  description:
                    "Before a company deletes the training records of somebody who left. {count} is how many a law still asks it to keep.",
                  message:
                    "They go for good, their certificates too. {count, plural, one {# stays, because the law asks for it.} other {# stay, because the law asks for them.}}",
                  values: { count: stay },
                })
              : t("They go for good, their certificates too.")
          }
          onClose={() => setIsAsking(false)}
          onConfirm={() =>
            change(() => deleteRecordsAction(company, id), {
              onReady: () => {
                setIsAsking(false);
                showSuccessToast(t("Deleted"));
              },
            })
          }
          title={t({
            description: "A question before deleting. {name} is somebody who left the company.",
            message: "Delete {name}’s records?",
            values: { name },
          })}
        >
          {records.length > 0 && (
            <a
              className="w-fit text-sm font-medium underline underline-offset-4"
              download
              href={downloadHref}
            >
              {t({
                description: "A link in a question before deleting somebody's training records.",
                message: "Download them first",
              })}
            </a>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}

/** What the company has of somebody who left. It's all still there until the company deletes it. */
export function LeftPersonRecords({
  company,
  downloadHref,
  mayDelete,
  person,
}: {
  company: string;
  downloadHref: string;
  mayDelete: boolean;
  person: LeftPerson;
}) {
  const t = useExtracted();
  const titleOf = useGivenTitle();
  const { finished, records, today } = person;
  const words = useDayWords(today);
  const hasLinks = records.some(({ code, hasFile }) => code || hasFile);

  if (records.length + finished.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">
        {t({
          description: "On the page of somebody who left: the company has no training of theirs.",
          message: "No training recorded",
        })}
      </p>
    );
  }

  return (
    <>
      <PageSection>
        <PageSectionTitle>
          {t({
            description: "Title over the courses somebody finished before they left a company.",
            message: "What they finished",
          })}
        </PageSectionTitle>
        <ListGroup>
          {records.map((record) => (
            <RecordRow
              company={company}
              hasLinks={hasLinks}
              key={record.id}
              record={record}
              today={today}
            />
          ))}
          {finished.map((work) => (
            <ListRow key={work.id}>
              <ListRowIcon>
                <GivenIcon isRequired={false} kind={work.kind} />
              </ListRowIcon>
              <ListRowContent>
                <ListRowTitle>{titleOf(work)}</ListRowTitle>
              </ListRowContent>
              <ListRowTrailing>{words(work.doneOn)}</ListRowTrailing>
              {hasLinks && <ListRowChevronSpace />}
            </ListRow>
          ))}
        </ListGroup>
      </PageSection>
      <ListGroup>
        {records.length > 0 && (
          <a className={LIST_ROW_INTERACTIVE_CLASS} download href={downloadHref}>
            <ListRowIcon>
              <DownloadIcon aria-hidden="true" />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Download their records")}</ListRowTitle>
            </ListRowContent>
          </a>
        )}
        {mayDelete && (
          <DeleteRecords company={company} downloadHref={downloadHref} person={person} />
        )}
      </ListGroup>
    </>
  );
}
