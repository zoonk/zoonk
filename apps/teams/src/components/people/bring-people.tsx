"use client";

import { CompanyName } from "@/components/steps/company-name";
import { StepPage } from "@/components/steps/step-page";
import { useChange } from "@/components/use-change";
import { readListAction } from "@/lib/actions/company-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { type MyCompany } from "@zoonk/core/teams/company/my-companies";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListGroup,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { LearnLink } from "@zoonk/learn/learn-link";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { buttonVariants } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Textarea } from "@zoonk/ui/components/textarea";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { cn } from "@zoonk/ui/lib/utils";
import { LinkIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";

/** What one request to our servers can carry. */
const MAX_BYTES = 4_000_000;

const ACCEPT = ".csv,.tsv,.txt,.xlsx,.ods,.docx,.pdf";

/** Browsers name a file by its ending or not at all, so the ending decides when they don't. */
const TYPES: Readonly<Record<string, string>> = {
  csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ods: "application/vnd.oasis.opendocument.spreadsheet",
  pdf: "application/pdf",
  tsv: "text/tab-separated-values",
  txt: "text/plain",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function DropList({ onFile, reading }: { onFile: (file: File) => void; reading: boolean }) {
  const t = useExtracted();
  const [over, setOver] = useState(false);

  return (
    <div
      aria-busy={reading}
      className={cn(
        "border-input flex min-h-56 flex-col items-center justify-center gap-4 rounded-xl border border-dashed px-5 text-center",
        over && "bg-muted",
      )}
      onDragLeave={() => setOver(false)}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const [file] = event.dataTransfer.files;

        if (file && !reading) {
          onFile(file);
        }
      }}
    >
      {reading ? (
        <>
          <Spinner aria-hidden="true" className="size-6" />
          <span className="font-medium" role="status">
            {t("Reading your list…")}
          </span>
        </>
      ) : (
        <>
          <UploadIcon aria-hidden="true" className="text-muted-foreground size-6" />
          <span className="text-lg font-semibold">{t("Drop any list")}</span>
          <FileButton
            accept={ACCEPT}
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              event.target.value = "";

              if (file) {
                onFile(file);
              }
            }}
          >
            {t("Choose a file")}
          </FileButton>
        </>
      )}
    </div>
  );
}

/** A spreadsheet, a payroll file or names pasted from anywhere. None of it is needed to start. */
export function BringPeople({
  company,
  isNew,
}: {
  company: MyCompany;
  /** Right after opening the company, so it can wait. */
  isNew: boolean;
}) {
  const t = useExtracted();
  const id = useId();
  const router = useRouter();
  const { change, pending } = useChange();
  const [text, setText] = useState("");
  const { address } = company;

  const send = (form: FormData) =>
    change(() => readListAction(address, form), {
      onReady: ({ id: listId }) => router.push(getCompanyPath(address, `/people/add/${listId}`)),
      refusals: {
        nobodyFound: t("We couldn’t find any names there. Try a list with a name on each line."),
        tooBig: t("That file is over 4 MB. Leave only the list of people in it."),
      },
    });

  const sendFile = (file: File) => {
    if (file.size > MAX_BYTES) {
      showErrorToast(t("That file is over 4 MB. Leave only the list of people in it."));
      return;
    }

    const ending = file.name.split(".").at(-1)?.toLowerCase() ?? "";
    const form = new FormData();
    form.set("file", new File([file], file.name, { type: TYPES[ending] ?? file.type }));
    send(form);
  };

  return (
    <StepPage
      end={
        <LearnLink
          className={buttonVariants({ variant: "ghost" })}
          href={isNew ? getCompanyPath(address) : getCompanyPath(address, "/people")}
        >
          {isNew
            ? t({
                description: "Skips bringing people to a new company for now.",
                message: "Later",
              })
            : t("Cancel")}
        </LearnLink>
      }
      mark={<CompanyName {...company} />}
      title={t("Bring your people")}
    >
      <DropList onFile={sendFile} reading={pending} />
      <PageSection>
        <PageSectionTitle>
          <label htmlFor={id}>{t("Or paste their names")}</label>
        </PageSectionTitle>
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData();
            form.set("text", text);
            send(form);
          }}
        >
          <Textarea
            className="min-h-28"
            id={id}
            onChange={(event) => setText(event.target.value)}
            placeholder={"Nina Park, nina@company.com\nLeo Martins, leo@company.com"}
            value={text}
          />
          {text.trim() !== "" && (
            <EnterButton busy={pending} className="self-start" size="lg" type="submit">
              {t("Continue")}
            </EnterButton>
          )}
        </form>
      </PageSection>
      <ListGroup>
        <ListRowLink href={getCompanyPath(address, "/people/link")}>
          <ListRowIcon>
            <LinkIcon aria-hidden="true" />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Send a link to your group chat")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
      </ListGroup>
    </StepPage>
  );
}
