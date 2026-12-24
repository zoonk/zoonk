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
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { FileTextIcon, FolderIcon, LinkIcon, PlusIcon, SparklesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { type CourseMaterial, type Picked } from "./use-course-material";
import { useCourseRefusals } from "./use-refusals";

const MAX_ADDRESS = 2000;
const MAX_TITLE = 80;

type Opened = "blank" | "documents" | "link" | null;

function DocumentToPick({ document, onPick }: { document: Picked; onPick: () => void }) {
  return (
    <ListRowButton chevron={false} onClick={onPick}>
      <ListRowIcon>
        <FileTextIcon />
      </ListRowIcon>
      <ListRowContent>
        <ListRowTitle>{document.title}</ListRowTitle>
      </ListRowContent>
    </ListRowButton>
  );
}

/** Picks one of the documents the company added before. None is read for a course unless somebody picks it. */
function PickDocument({
  documents,
  onClose,
  onPick,
}: {
  documents: readonly Picked[];
  onClose: () => void;
  onPick: (document: Picked) => void;
}) {
  const t = useExtracted();

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Your documents")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="pt-2 pb-6">
          <ListGroup>
            {documents.map((document) => (
              <DocumentToPick
                document={document}
                key={document.id}
                onPick={() => {
                  onPick(document);
                  onClose();
                }}
              />
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** The other ways to a course: a page or a folder, what's there already, their own AI, or an empty one. */
export function StartFrom({
  company,
  documents,
  material,
}: {
  company: string;
  documents: readonly Picked[];
  material: CourseMaterial;
}) {
  const t = useExtracted();
  const router = useRouter();
  const refusals = useCourseRefusals();
  const { change } = useChange();
  const [opened, setOpened] = useState<Opened>(null);
  const close = () => setOpened(null);

  return (
    <PageSection>
      <PageSectionTitle>
        {t({ description: "Title over other ways to make a course.", message: "Or start from" })}
      </PageSectionTitle>
      <ListGroup>
        <ListRowLink href={getCompanyPath(company, OWN_AI_PATH)}>
          <ListRowIcon>
            <SparklesIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("Your own AI")}</ListRowTitle>
          </ListRowContent>
        </ListRowLink>
        <ListRowButton onClick={() => setOpened("link")}>
          <ListRowIcon>
            <LinkIcon />
          </ListRowIcon>
          <ListRowContent>
            <ListRowTitle>{t("A page or a folder")}</ListRowTitle>
          </ListRowContent>
        </ListRowButton>
        {documents.length > 0 && (
          <ListRowButton onClick={() => setOpened("documents")}>
            <ListRowIcon>
              <FolderIcon />
            </ListRowIcon>
            <ListRowContent>
              <ListRowTitle>{t("Your documents")}</ListRowTitle>
            </ListRowContent>
          </ListRowButton>
        )}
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
      </ListGroup>

      {opened === "documents" && (
        <PickDocument documents={documents} onClose={close} onPick={material.pick} />
      )}
      {opened === "link" && (
        <EditTextDialog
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
      {opened === "blank" && (
        <EditTextDialog
          label={t("Name")}
          maxLength={MAX_TITLE}
          onClose={close}
          onSave={async (title) => {
            const made = await startBlankAction(company, { requestId: crypto.randomUUID(), title });

            if (made.status !== "ready") {
              change(async () => made, { refusals });
              return false;
            }

            router.push(getDraftPath({ company, trainingId: made.data.trainingId }));
            return true;
          }}
          title={t("New course")}
          value=""
        />
      )}
    </PageSection>
  );
}
