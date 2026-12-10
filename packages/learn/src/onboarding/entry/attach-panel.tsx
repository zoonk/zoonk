"use client";

import { MAX_PASTED_TEXT_LENGTH } from "@zoonk/core/library/sources/source-limits";
import { Button } from "@zoonk/ui/components/button";
import { FileButton } from "@zoonk/ui/components/file-button";
import { Spinner } from "@zoonk/ui/components/spinner";
import { Textarea } from "@zoonk/ui/components/textarea";
import { cn } from "@zoonk/ui/lib/utils";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { FileTextIcon, LinkIcon, PaperclipIcon, UploadIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState, useTransition } from "react";
import { useLearnerAllowance } from "../../_components/allowance-context";
import { findShownAllowance } from "../../_components/allowance-item";
import { toHelpLimit } from "../../_components/comes-back-words";
import { HelpLimitNotice } from "../../_components/help-limit-notice";
import { type Allowance, AllowanceCells } from "../../_components/limit-row";
import { SURFACE_CLASS } from "../../_components/surface";
import { useLearnRoutes } from "../../learn-context";
import { LearnLink } from "../../learn-link";
import {
  type AttachOutcome,
  type AttachedSource,
  type GoalAttachActions,
} from "../onboarding-actions";
import { PasteLink } from "./paste-link";

/** Every uploads limit draws what it limits, at the cap and on a refused add alike. */
const UPLOADS_MARK = <PaperclipIcon aria-hidden="true" />;

/** What the uploads route reads. */
const ACCEPTED_FILES =
  ".pdf,.docx,.pptx,.txt,.md,.jpg,.jpeg,.png,.webp,application/pdf,text/plain,text/markdown,image/jpeg,image/png,image/webp";

const PANEL_CLASS = cn(SURFACE_CLASS, "flex flex-col gap-3 p-4");

type NotAttached = Exclude<AttachOutcome, { status: "attached" }>;
type AttachFailure = Exclude<NotAttached, { status: "limitReached" }>;

function useAttachError() {
  const t = useExtracted();

  return (outcome: AttachFailure): string => {
    switch (outcome.status) {
      case "slowDown":
        return t("You're adding material quickly. Try again in a few minutes.");
      case "unsupported":
        return t("We can't read this file. Try a PDF, a photo, Word, PowerPoint or text.");
      case "signInRequired":
      case "overBound":
        return t("Create an account to add your own material.");
      case "failed":
        return t("We couldn't add that. Try again in a moment.");
      default:
        return t("We couldn't add that. Try again in a moment.");
    }
  };
}

export function SignUpPrompt({ signUpHref }: { signUpHref: string }) {
  const t = useExtracted();

  return (
    <div className={PANEL_CLASS}>
      <p className="font-medium">{t("Study your own material")}</p>
      <p className="text-muted-foreground text-sm">
        {t("Create a free account to add a PDF, a photo of your notes or any text to your goal.")}
      </p>
      <PendingLink
        className="text-foreground self-start text-sm font-medium underline underline-offset-4"
        href={signUpHref}
      >
        {t("Create a free account")}
      </PendingLink>
    </div>
  );
}

function PasteText({ onAdd, pending }: { onAdd: (text: string) => void; pending: boolean }) {
  const t = useExtracted();
  const inputId = useId();
  const [text, setText] = useState("");

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();

        if (text.trim()) {
          onAdd(text.trim());
        }
      }}
    >
      <label className="sr-only" htmlFor={inputId}>
        {t("Your text")}
      </label>
      <Textarea
        autoFocus
        className="max-h-60 min-h-24"
        id={inputId}
        maxLength={MAX_PASTED_TEXT_LENGTH}
        onChange={(event) => setText(event.target.value)}
        placeholder={t("Paste the syllabus, your notes or a chapter")}
        value={text}
      />
      <Button
        className="self-start"
        disabled={pending || !text.trim()}
        focusableWhenDisabled
        size="lg"
        type="submit"
        variant="outline"
      >
        {t("Add text")}
      </Button>
    </form>
  );
}

/** The uploads left, from three, as cells with the count beside them. */
function UploadsLeft({ allowance }: { allowance: Allowance }) {
  const t = useExtracted();

  return (
    <p
      className="text-muted-foreground flex items-center gap-3 font-mono text-xs tabular-nums"
      data-slot="uploads-left"
    >
      <AllowanceCells allowance={allowance} />
      {t({
        description: "Beside the cells of uploads a free learner has left, as in “2 uploads left”.",
        message: "{count, plural, one {# upload left} other {# uploads left}}",
        values: { count: allowance.left },
      })}
    </p>
  );
}

type OverBound = Extract<AttachOutcome, { status: "overBound" }>;

type AttachControlsProps = {
  attach: GoalAttachActions;
  autoFocus?: boolean;
  language: string;
  onAttached: (source: AttachedSource) => void;
  /** A guest's file past their bounds, which a host that takes guests' files shows as its chip. */
  onOverBound?: (refused: OverBound) => void;
};

/** A free learner's uploads, once three or fewer are left, and the limit once none are. */
export function useShownUploads() {
  return findShownAllowance({ allowance: useLearnerAllowance(), kind: "upload" });
}

/** From three uploads left the controls draw them, and at none the limit takes their place. */
export function AttachControls({
  attach,
  autoFocus,
  language,
  onAttached,
  onOverBound,
}: AttachControlsProps) {
  const t = useExtracted();
  const errorFor = useAttachError();
  const routes = useLearnRoutes();
  const uploads = useShownUploads();
  const [pasting, setPasting] = useState<"link" | "text" | null>(null);
  const [failure, setFailure] = useState<NotAttached | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggle = (way: "link" | "text") => {
    setFailure(null);
    setPasting((previous) => (previous === way ? null : way));
  };

  const add = (run: () => Promise<AttachOutcome>) =>
    startTransition(async () => {
      setFailure(null);
      const outcome = await run().catch((): AttachOutcome => ({ status: "failed" }));

      if (outcome.status === "attached") {
        setPasting(null);
        onAttached(outcome.source);
        return;
      }

      if (outcome.status === "overBound" && onOverBound) {
        setPasting(null);
        onOverBound(outcome);
        return;
      }

      setFailure(outcome);
    });

  if (uploads?.limit) {
    return (
      <HelpLimitNotice
        allowance={uploads.allowance}
        kind="uploads"
        limit={uploads.limit}
        linkComponent={LearnLink}
        mark={UPLOADS_MARK}
        routes={routes}
      />
    );
  }

  return (
    <>
      {uploads && <UploadsLeft allowance={uploads.allowance} />}

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <FileButton
          accept={ACCEPTED_FILES}
          aria-disabled={isPending || undefined}
          autoFocus={autoFocus}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";

            if (file) {
              add(() => attach.file({ file, language }));
            }
          }}
          // Not `disabled`: that would drop keyboard focus to the page while the file uploads.
          onClick={(event) => {
            if (isPending) {
              event.preventDefault();
            }
          }}
        >
          <UploadIcon aria-hidden="true" data-icon="inline-start" />
          {t("Upload a file")}
        </FileButton>

        <Button
          aria-pressed={pasting === "text"}
          className="aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
          disabled={isPending}
          icon={<FileTextIcon aria-hidden="true" />}
          onClick={() => toggle("text")}
          variant="outline"
        >
          {t("Paste text")}
        </Button>

        <Button
          aria-pressed={pasting === "link"}
          className="aria-pressed:bg-secondary aria-pressed:text-secondary-foreground"
          disabled={isPending}
          icon={<LinkIcon aria-hidden="true" />}
          onClick={() => toggle("link")}
          variant="outline"
        >
          {t("Paste a link")}
        </Button>
      </div>

      {pasting === "text" && (
        <PasteText
          onAdd={(text) => add(() => attach.text({ language, text }))}
          pending={isPending}
        />
      )}

      {pasting === "link" && (
        <PasteLink onAdd={(url) => add(() => attach.link({ language, url }))} pending={isPending} />
      )}

      {isPending && (
        <p aria-live="polite" className="flex items-center gap-2 text-sm" role="status">
          <Spinner className="size-4" />
          {t("Adding your material…")}
        </p>
      )}

      {failure?.status === "limitReached" && (
        <div role="alert">
          <HelpLimitNotice
            kind="uploads"
            limit={toHelpLimit(failure)}
            linkComponent={LearnLink}
            mark={UPLOADS_MARK}
            routes={routes}
          />
        </div>
      )}

      {failure && failure.status !== "limitReached" && (
        <p className="text-destructive-text text-sm" role="alert">
          {errorFor(failure)}
        </p>
      )}
    </>
  );
}

/** At the upload limit the panel is only its title and the limit's row, with no card around them. */
export function AttachPanel(props: AttachControlsProps) {
  const t = useExtracted();
  const capped = Boolean(useShownUploads()?.limit);

  return (
    <div className={capped ? "flex flex-col gap-1" : PANEL_CLASS}>
      <div className="flex flex-col gap-1">
        <p className="font-medium">{t("Study your own material")}</p>
        {!capped && (
          <p className="text-muted-foreground text-sm">{t("Your plan and lessons will use it.")}</p>
        )}
      </div>

      <AttachControls {...props} />
    </div>
  );
}
