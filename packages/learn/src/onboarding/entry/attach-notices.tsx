"use client";

import { MAX_GOAL_SOURCES } from "@zoonk/core/goals/goal-input-limits";
import { PendingLink } from "@zoonk/ui/patterns/links/pending-link";
import { PaperclipIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useLearnerAllowance } from "../../_components/allowance-context";
import { findShownAllowance } from "../../_components/allowance-item";
import { toHelpLimit } from "../../_components/comes-back-words";
import { HelpLimitNotice, useLiveLimit } from "../../_components/help-limit-notice";
import { type Allowance, AllowanceCells } from "../../_components/limit-row";
import { useLearnRoutes } from "../../learn-context";
import { LearnLink } from "../../learn-link";
import { type AttachedSource } from "../onboarding-actions";
import { UnreadableNote, useMaterialFullLine } from "./attached-chips";
import { type StartAttachment } from "./material-goal";
import { type AttachFailure } from "./material-items";

/** Every uploads limit draws what it limits, at the cap and on a refused add alike. */
const UPLOADS_MARK = <PaperclipIcon aria-hidden="true" />;

type LineFailure = Exclude<AttachFailure, { status: "limitReached" }>;

function useAttachError() {
  const t = useExtracted();
  const fullLine = useMaterialFullLine();

  return (outcome: LineFailure): string => {
    switch (outcome.status) {
      case "full":
        return fullLine;
      case "tooLong":
        return t({
          description:
            "When the learner pastes more text than one piece of material can hold (about 100 pages). Nothing was added.",
          message: "This text is too long to add. Save it as a file and attach that instead.",
        });
      case "slowDown":
        return t("You're adding material quickly. Try again in a few minutes.");
      case "unreadableLink":
        return t({
          description:
            "When a link the learner added leads to a page with nothing we can read on it. Nothing was added.",
          message: "We couldn't read that page. Try another link or paste its text.",
        });
      case "unsupported":
        return t("We can't read this file. Try a PDF, a photo, Word, PowerPoint or text.");
      case "signInRequired":
        return t("Create an account to add your own material.");
      case "failed":
        return t("We couldn't add that. Try again in a moment.");
      default:
        return t("We couldn't add that. Try again in a moment.");
    }
  };
}

/** What stopped material from going in, announced as it happens. */
export function AttachFailureNotice({ failure }: { failure: AttachFailure | null }) {
  const errorFor = useAttachError();
  const routes = useLearnRoutes();

  if (!failure) {
    return null;
  }

  if (failure.status === "limitReached") {
    return (
      <div role="alert">
        <HelpLimitNotice
          kind="uploads"
          limit={toHelpLimit(failure)}
          linkComponent={LearnLink}
          mark={UPLOADS_MARK}
          routes={routes}
        />
      </div>
    );
  }

  return (
    <p className="text-destructive-text text-sm" role="alert">
      {errorFor(failure)}
    </p>
  );
}

function toSignUpLink({ href, onLeave }: { href: string; onLeave?: () => void }) {
  return function SignUpLink(chunks: React.ReactNode) {
    return (
      <PendingLink
        className="text-foreground font-medium underline underline-offset-4"
        href={href}
        onClick={onLeave}
      >
        {chunks}
      </PendingLink>
    );
  };
}

/**
 * For a guest: an account adds material, and keeps what they're holding, which `onLeave` saves for
 * their return.
 */
export function SignUpPrompt({
  holding,
  onLeave,
  signUpHref,
}: {
  holding: boolean;
  onLeave?: () => void;
  signUpHref: string;
}) {
  const t = useExtracted();
  const link = toSignUpLink({ href: signUpHref, onLeave });

  return (
    <p className="text-muted-foreground text-sm" role="status">
      {holding
        ? t.rich({
            description:
              "Under the goal box when a visitor without an account has material in it. The link opens sign-up, and their words and material are kept for their return.",
            message: "<link>Create a free account</link> to send your material with your goal.",
            values: { link },
          })
        : t.rich({
            description:
              "Under the goal box when a visitor without an account adds material. The link opens sign-up.",
            message:
              "<link>Create a free account</link> to add a PDF, a photo of your notes or any text to your goal.",
            values: { link },
          })}
    </p>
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

/** A free learner's uploads, once three or fewer are left, and the limit once none are. */
export function useShownUploads() {
  const uploads = findShownAllowance({ allowance: useLearnerAllowance(), kind: "upload" });
  const limit = useLiveLimit(uploads?.limit ?? null);
  return uploads?.limit && !limit ? null : uploads;
}

/** At the upload limit the paperclip leaves the box, and this takes its place under it, untapped. */
function UploadsLimit() {
  const routes = useLearnRoutes();
  const uploads = useShownUploads();

  if (!uploads?.limit) {
    return null;
  }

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

export function UploadAllowance({
  capped,
  failure,
  showRemaining = true,
}: {
  capped: boolean;
  failure: AttachFailure | null;
  showRemaining?: boolean;
}) {
  const uploads = useShownUploads();

  if (failure?.status === "limitReached") {
    return null;
  }

  if (capped) {
    return <UploadsLimit />;
  }

  return showRemaining && uploads && <UploadsLeft allowance={uploads.allowance} />;
}

/** Read by screen readers once material is in; keyed, so a second "Your text" is heard too. */
export function AddedAnnouncement({
  added,
  attached,
}: {
  added: AttachedSource | null;
  attached: readonly StartAttachment[];
}) {
  const t = useExtracted();

  return (
    <p className="sr-only" role="status">
      {added && attached.some((item) => item.id === added.id) && (
        <span key={added.id}>
          {t({
            description:
              "Read by screen readers once material is added. {title} is a file's name, a link or “Your text”.",
            message: "Added to your material: {title}",
            values: { title: added.title || t("Your text") },
          })}
        </span>
      )}
    </p>
  );
}

/**
 * Under a box that takes material: what was added, what couldn't be read or added, the most it
 * takes, and the uploads left. `children` is the box's own line, such as a sign-up prompt.
 */
export function MaterialNotices({
  added,
  attached,
  capped,
  children,
  failure,
}: {
  added: AttachedSource | null;
  attached: readonly StartAttachment[];
  /** At the upload limit, which shows here untapped. */
  capped: boolean;
  children?: React.ReactNode;
  failure: AttachFailure | null;
}) {
  const fullLine = useMaterialFullLine();

  return (
    <>
      <AddedAnnouncement added={added} attached={attached} />
      <UnreadableNote items={attached} />
      <AttachFailureNotice failure={failure} />

      {attached.length >= MAX_GOAL_SOURCES && failure?.status !== "full" && (
        <p className="text-muted-foreground text-sm" role="status">
          {fullLine}
        </p>
      )}

      {children}

      <UploadAllowance
        capped={capped}
        failure={failure}
        showRemaining={attached.some((item) => item.kind !== "text")}
      />
    </>
  );
}
