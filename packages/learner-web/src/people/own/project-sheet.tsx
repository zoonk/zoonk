"use client";

import { type OwnPage } from "@zoonk/core/people/profile/contract";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRef, useState, useTransition } from "react";
import { EditSheet } from "./edit-sheet";
import { removePageRowAction, savePageProjectAction } from "./own-page-actions";
import { useOwnPage, usePageSave } from "./own-page-context";
import { sendPicture, uploadPicture } from "./page-picture-request";
import { type ProjectDraft, ProjectFields } from "./project-fields";
import { ProjectPictureField } from "./project-picture-field";
import { showPageAgainAction } from "./show-page-again-action";
import { ShownRow } from "./shown-row";
import { toWebAddress } from "./to-web-address";
import { usePickedFile } from "./use-picked-file";
import { useShowPictureOutcome } from "./use-picture-outcome";
import { useRowId } from "./use-row-id";

type Project = OwnPage["projects"][number];

const EMPTY: ProjectDraft = { about: "", line: "", roleId: "", skillIds: [], title: "", url: "" };

function toDraft(project: Project | null): ProjectDraft {
  return project
    ? {
        about: project.about ?? "",
        line: project.line ?? "",
        roleId: project.roleId ?? "",
        skillIds: project.skillIds,
        title: project.title,
        url: project.url ?? "",
      }
    : EMPTY;
}

/** Something they made: its picture, a title and as much about it as they like. */
export function ProjectSheet({
  onClose,
  onRemoved = onClose,
  project,
}: {
  onClose: () => void;
  onRemoved?: () => void;
  project: Project | null;
}) {
  const t = useExtracted();
  const showPictureOutcome = useShowPictureOutcome();
  const { page } = useOwnPage();
  const [isSending, startSending] = useTransition();
  const id = useRowId(project?.id);
  const { file, preview, setFile } = usePickedFile();
  const uploading = useRef<Promise<string | null> | null>(null);

  // It's sent while they fill in the rest, so saving waits only for its check.
  const pickFile = (picked: File | null) => {
    uploading.current = picked && uploadPicture(picked);
    setFile(picked);
  };

  // A project keeps its first save when its picture then fails, so the next press changes it.
  const isNew = !page.projects.some((row) => row.id === id);

  const [draft, setDraft] = useState<ProjectDraft>(() => toDraft(project));

  const change = (next: Partial<ProjectDraft>) => setDraft((current) => ({ ...current, ...next }));

  const url = toWebAddress(draft.url);
  const typed = [draft.title.trim(), draft.line.trim(), draft.about.trim(), url];
  const { isPending, save } = usePageSave();
  const isWrongLink = Boolean(draft.url.trim()) && !url;

  const sendFile = () => {
    if (!file) {
      onClose();
      return;
    }

    startSending(async () => {
      const { data } = await safeAsync(() =>
        sendPicture({
          file,
          path: `/v1/me/page/projects/${id}/picture`,
          uploading: uploading.current,
        }),
      );

      uploading.current = null;
      const outcome = data ?? "failed";
      showPictureOutcome(outcome);

      await safeAsync(() => showPageAgainAction());

      startSending(() => {
        if (outcome === "saved") {
          onClose();
        } else if (outcome !== "failed") {
          setFile(null);
        }
      });
    });
  };

  return (
    <EditSheet
      isBusy={isPending || isSending}
      startsTyping={false}
      isReady={Boolean(draft.title.trim()) && !isWrongLink}
      onClose={onClose}
      onRemove={
        project
          ? () =>
              save({
                action: () => removePageRowAction({ id, section: "projects" }),
                onSaved: onRemoved,
              })
          : undefined
      }
      onSave={() =>
        save({
          action: () =>
            savePageProjectAction({
              isNew,
              row: {
                about: draft.about,
                id,
                line: draft.line,
                roleId: draft.roleId || null,
                skillIds: draft.skillIds,
                title: draft.title.trim(),
                url,
              },
            }),
          onSaved: sendFile,
          typed,
        })
      }
      title={
        project
          ? t({
              description: "Over the fields of something somebody made.",
              message: "Edit project",
            })
          : t({
              description: "Adds something somebody made to their page.",
              message: "Add a project",
            })
      }
    >
      <ProjectPictureField
        imageUrl={project?.imageUrl ?? null}
        onPick={pickFile}
        preview={preview}
      />
      <ProjectFields draft={draft} isWrongLink={isWrongLink} onChange={change} />
      {project && (
        <ShownRow
          id={id}
          isShown={page.projects.find((row) => row.id === id)?.isShown ?? project.isShown}
          section="projects"
          typed={typed}
        />
      )}
    </EditSheet>
  );
}
