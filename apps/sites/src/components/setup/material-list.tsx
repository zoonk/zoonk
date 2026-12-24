"use client";

import {
  type AcademyMaterial,
  type AcademySource,
} from "@zoonk/core/brands/pages/get-academy-material";
import { SOURCE_UPLOAD_CONTENT_TYPES } from "@zoonk/core/library/sources/source-limits";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import { ListGroup } from "@zoonk/learn/_components/list-group";
import { DoneMark } from "@zoonk/learn/_components/status-mark";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { RefreshUntilReady } from "@zoonk/learner-web/lib/http/refresh-until-ready";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { safeAsync } from "@zoonk/utils/error";
import {
  CircleHelpIcon,
  FileTextIcon,
  GlobeIcon,
  LifeBuoyIcon,
  PlusIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";
import { useState, useTransition } from "react";
import { ORIGIN_ICONS, usePageCount } from "../dashboard/sources/document-words";
import { useAddDocument } from "../dashboard/sources/use-add-document";
import { useReadableFiles } from "../dashboard/sources/use-readable-files";
import { type Company } from "../dashboard/sources/website-mark";
import { AddQuestions } from "./add-questions";
import { KnownSoFar } from "./known-so-far";
import { AddRow, SourceRow } from "./material-rows";
import { SourceSheet } from "./source-sheet";
import { SuggestedRow } from "./suggested-row";

const ACCEPTED = [...SOURCE_UPLOAD_CONTENT_TYPES, ".md"].join(",");
const MAX_ADDRESS = 2000;
/** Past this, a count says more than the names. */
const MAX_NAMED = 2;

type Adding = "help" | "questions" | "website";

/** A website that could be anyone's once it's read: nothing is written from it until they show it's theirs. */
function needsProof({ reading, website }: AcademySource): boolean {
  return !reading && website !== null && !website.isOwn;
}

function useSourceLine(source: AcademySource): string | null {
  const t = useExtracted();
  const format = useFormatter();
  const pages = usePageCount(source);
  const { finds, problem, reading } = source;

  if (problem && !reading) {
    return t("We couldn’t read it");
  }

  if (needsProof(source)) {
    return t({
      description:
        "Under a website a company added that may be someone else's: until it shows the website is its own, its courses aren't written from it.",
      message: "Show it’s yours and we’ll use it",
    });
  }

  if (finds.length > MAX_NAMED) {
    return t({
      description:
        "Under a company's website: how many of its products and services we found on it.",
      message: "{count, number} things you sell",
      values: { count: finds.length },
    });
  }

  return finds.length > 0
    ? t({
        description:
          "Under a website a company added: the one or two products we found on it, such as “Found Halden Bikes”.",
        message: "Found {products}",
        values: { products: format.list(finds) },
      })
    : pages;
}

/** How it stands: being read, read, or waiting for the company to do something about it. */
function SourceMark({ source }: { source: AcademySource }) {
  const t = useExtracted();

  if (source.reading) {
    return (
      <Spinner
        aria-label={t({
          description: "[being-read] Our AI is reading the document or jobs page.",
          id: "beingRead",
          message: "Reading",
        })}
      />
    );
  }

  return source.problem || needsProof(source) ? (
    <TriangleAlertIcon
      aria-label={source.problem ? t("Couldn’t be read") : t("Not used yet")}
      className="text-warning size-5"
      role="img"
    />
  ) : (
    <DoneMark className="size-5" />
  );
}

function Source({ onOpen, source }: { onOpen: (id: string) => void; source: AcademySource }) {
  const line = useSourceLine(source);
  const { id, origin, title, website } = source;

  return (
    <SourceRow
      icon={ORIGIN_ICONS[origin]}
      line={line}
      // The academy is written from this one, so there's nothing to do about it.
      onPress={website?.isMain ? undefined : () => onOpen(id)}
      title={title}
    >
      <SourceMark source={source} />
    </SourceRow>
  );
}

/** The company's own words for what it has, each a place where something is still missing. */
function AddAddress({ kind, onClose }: { kind: "help" | "website"; onClose: () => void }) {
  const t = useExtracted();
  const router = useRouter();
  const addDocument = useAddDocument();

  return (
    <EditTextDialog
      label={t("Web address")}
      maxLength={MAX_ADDRESS}
      onClose={onClose}
      onSave={async (url) => {
        const added = await addDocument({ kind: "address", url }, "product");

        if (added) {
          router.refresh();
        }

        return added !== null;
      }}
      placeholder={kind === "help" ? "help.yourcompany.com" : "shop.yourcompany.com"}
      saveLabel={t("Add")}
      title={kind === "help" ? t("Help center or guides") : t("Another website")}
      value=""
    />
  );
}

/** Sends the files someone picked, and shows each in the list until it's there for real. */
export function useSendFiles() {
  const router = useRouter();
  const addDocument = useAddDocument();
  const readFiles = useReadableFiles();
  const [sending, setSending] = useState<string[]>([]);
  const [, startTransition] = useTransition();

  const send = (files: readonly File[]) => {
    const materials = readFiles(files);
    const names = files.map((file) => file.name);
    setSending((current) => [...current, ...names]);

    startTransition(async () => {
      await safeAsync(() =>
        Promise.all(materials.map((material) => addDocument(material, "product"))),
      );

      router.refresh();

      startTransition(() =>
        setSending((current) => current.filter((name) => !names.includes(name))),
      );
    });
  };

  return { send, sending };
}

/** What we could still read, and why it's worth giving. */
function AddRows({
  material: { hasRoom, questions, suggested },
  onAdd,
  onFiles,
}: {
  material: AcademyMaterial;
  onAdd: (kind: Adding) => void;
  onFiles: (files: readonly File[]) => void;
}) {
  const t = useExtracted();
  const help = t("Help center or guides");
  const ask = t("What customers ask you");
  const website = t("Another website");
  const files = t("Files");

  const add = (kind: Adding, label: string) => (
    <Button aria-label={label} onClick={() => onAdd(kind)} size="icon-bar" variant="outline">
      <PlusIcon aria-hidden="true" />
    </Button>
  );

  const questionsRow = (
    <AddRow
      icon={CircleHelpIcon}
      line={
        questions.length > 0
          ? t({
              description:
                "[asked-count] Under “What customers ask you”: how many different questions we have.",
              id: "askedCount",
              message: "{count, plural, one {# question} other {# questions}}",
              values: { count: questions.length },
            })
          : t({
              description: "Says why to add the questions customers ask: the courses answer them.",
              message: "We answer the most common ones first",
            })
      }
      title={ask}
    >
      {add("questions", ask)}
    </AddRow>
  );

  if (!hasRoom) {
    return questionsRow;
  }

  return (
    <>
      {suggested.map((address) => (
        <SuggestedRow address={address} key={address} />
      ))}
      <AddRow
        icon={LifeBuoyIcon}
        line={t({
          description: "Says why to add a help center or guides: what courses get from them.",
          message: "Shows people how to use what you sell",
        })}
        title={help}
      >
        {add("help", help)}
      </AddRow>
      {questionsRow}
      <AddRow
        icon={GlobeIcon}
        line={t({
          description: "Says why to add another website: we find the products sold there too.",
          message: "Adds what you sell there",
        })}
        title={website}
      >
        {add("website", website)}
      </AddRow>
      <AddRow
        icon={FileTextIcon}
        line={t({
          description: "Examples of files a company can give us to write its courses from.",
          message: "Manuals, slides, brochures",
        })}
        title={files}
      >
        <FileButton
          accept={ACCEPTED}
          aria-label={files}
          multiple
          onChange={(event) => {
            onFiles([...(event.target.files ?? [])]);
            event.target.value = "";
          }}
          size="icon-bar"
        >
          <PlusIcon aria-hidden="true" />
        </FileButton>
      </AddRow>
    </>
  );
}

/** What we've read of the company, what we still could, and what that adds up to. */
export function MaterialList({
  company,
  files: { send, sending },
  material,
}: {
  company: Company;
  files: ReturnType<typeof useSendFiles>;
  material: AcademyMaterial;
}) {
  const t = useExtracted();
  const [adding, setAdding] = useState<Adding | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const { sources } = material;
  const source = sources.find(({ id }) => id === opened);
  const close = () => setAdding(null);

  return (
    <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_26rem]">
      <div className="flex flex-col gap-4">
        <ListGroup>
          {sources.map((read) => (
            <Source key={read.id} onOpen={setOpened} source={read} />
          ))}
          {sending.map((name) => (
            <SourceRow icon={FileTextIcon} key={name} title={name}>
              <Spinner aria-label={t("Sending")} />
            </SourceRow>
          ))}
          <AddRows material={material} onAdd={setAdding} onFiles={send} />
        </ListGroup>
        {sources.some(({ reading }) => reading) && <RefreshUntilReady again={t("Check again")} />}
      </div>

      <KnownSoFar
        company={company}
        material={material}
        onAddHelp={() => setAdding("help")}
        onAddQuestions={() => setAdding("questions")}
      />

      {(adding === "help" || adding === "website") && <AddAddress kind={adding} onClose={close} />}
      {adding === "questions" && <AddQuestions onClose={close} />}
      {source && <SourceSheet onClose={() => setOpened(null)} source={source} />}
    </div>
  );
}
