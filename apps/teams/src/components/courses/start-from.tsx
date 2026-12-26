"use client";

import { useChange } from "@/components/use-change";
import { startBlankAction } from "@/lib/actions/training-actions";
import { getCompanyPath } from "@/lib/company-paths";
import { OWN_AI_PATH, getDraftPath } from "@/lib/training-paths";
import { EditTextDialog } from "@zoonk/learn/_components/edit-text-dialog";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowIcon,
  ListRowLink,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { FolderIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useMemo, useState } from "react";
import { BringDocuments } from "./bring-documents";
import { type CourseMaterial, type Picked } from "./use-course-material";
import { useCourseRefusals } from "./use-refusals";

const MAX_ADDRESS = 2000;
const MAX_TITLE = 80;

type Opened = "blank" | "documents" | "link" | null;

function BlankCourse({ company, onClose }: { company: string; onClose: () => void }) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { save } = useChange();
  // The same press sent again, after a line that dropped, makes no second course.
  const requestId = useMemo(() => crypto.randomUUID(), []);

  return (
    <EditTextDialog
      saveLabel={t({
        description: "[start-button] Begins an activity, lesson, goal, or other learning flow.",
        message: "Start",
      })}
      label={t({
        description: "[item-name] A field: what a course is called.",
        id: "itemName",
        message: "Name",
      })}
      maxLength={MAX_TITLE}
      onClose={onClose}
      onSave={(title) =>
        save(() => startBlankAction(company, { requestId, title }), {
          onReady: ({ trainingId }) => router.push(getDraftPath({ company, trainingId })),
          refusals,
        })
      }
      title={t("New course")}
      value=""
    />
  );
}

export function StartFrom({
  canWrite,
  company,
  documents,
  material,
}: {
  /** Without a plan nobody can put anything in a blank one. */
  canWrite: boolean;
  company: string;
  documents: readonly Picked[];
  material: CourseMaterial;
}) {
  const t = useExtracted();
  const [opened, setOpened] = useState<Opened>(null);
  const close = () => setOpened(null);

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "Title over other ways to make a course.", message: "Or start from" })}
      </PageSectionTitle>
      <ListGroup>
        <ListRowButton onClick={() => setOpened("documents")}>
          <ListRowIcon>
            <FolderIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Your documents")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
        <ListRowLink href={getCompanyPath(company, OWN_AI_PATH)}>
          <ListRowIcon>
            <SparklesIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Your own AI")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
        {canWrite && (
          <ListRowButton onClick={() => setOpened("blank")}>
            <ListRowIcon>
              <PlusIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>
                {t({ description: "A course with nothing in it yet.", message: "A blank one" })}
              </ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        )}
      </ListGroup>

      {opened === "documents" && (
        <BringDocuments
          documents={documents}
          material={material}
          onClose={close}
          onLink={() => setOpened("link")}
        />
      )}
      {opened === "link" && (
        <EditTextDialog
          saveLabel={t("Add")}
          label={t("Address")}
          maxLength={MAX_ADDRESS}
          onClose={close}
          onSave={async (url) => {
            material.addLink(url);
            return true;
          }}
          placeholder="docs.example.com"
          title={t("A page or a folder")}
          value=""
        />
      )}
      {opened === "blank" && <BlankCourse company={company} onClose={close} />}
    </PageSection>
  );
}
