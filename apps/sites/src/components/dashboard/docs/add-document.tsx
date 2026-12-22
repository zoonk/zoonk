"use client";

import { type DocumentUse } from "@zoonk/core/brands/documents/contract";
import { ChoiceRows } from "@zoonk/learn/_components/choice-rows";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import {
  ListRow,
  ListRowContent,
  ListRowIcon,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { BottomBar, BottomBarActions } from "@zoonk/ui/components/bottom-bar";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { FileTextIcon, GlobeIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { useDocumentUses } from "./document-words";
import { PickMaterial } from "./pick-material";
import { type Material, sendDocument } from "./send-document";

function PickedMaterial({ material, onClear }: { material: Material; onClear: () => void }) {
  const t = useExtracted();
  const isFile = material.kind === "file";

  return (
    <ListRow className="items-center">
      <ListRowIcon>{isFile ? <FileTextIcon /> : <GlobeIcon />}</ListRowIcon>
      <ListRowContent>
        <ListRowTitle className="wrap-anywhere">
          {isFile ? material.file.name : material.url}
        </ListRowTitle>
      </ListRowContent>
      <Button
        aria-label={t("Choose something else")}
        edge="end"
        onClick={onClear}
        size="icon"
        variant="ghost"
      >
        <XIcon aria-hidden="true" />
      </Button>
    </ListRow>
  );
}

/** What to read first, then who it's for: that decides which lessons read it, and never changes. */
export function AddDocument() {
  const t = useExtracted();
  const router = useRouter();
  const uses = useDocumentUses();
  const [material, setMaterial] = useState<Material | null>(null);
  const [use, setUse] = useState<DocumentUse | null>(null);
  const [pending, startTransition] = useTransition();

  if (!material) {
    return <PickMaterial onPick={setMaterial} />;
  }

  function add(picked: Material, chosen: DocumentUse) {
    startTransition(async () => {
      const { data } = await safeAsync(() => sendDocument({ material: picked, use: chosen }));

      if (data?.status === "added") {
        router.replace(`/dashboard/docs/${data.documentId}`);
        return;
      }

      if (data?.status === "alreadyAdded") {
        showErrorToast(t("{title} is already in your docs.", { title: data.title }));
      } else if (data?.status === "invalid" && picked.kind === "address") {
        showErrorToast(t("We can’t open that address. Check it and try again."));
      } else {
        showErrorToast(t("That didn’t go through. Try again."));
      }
    });
  }

  return (
    <>
      <PickedMaterial material={material} onClear={() => setMaterial(null)} />
      <ChoiceRows
        choices={uses.map(({ icon, label, value, who }) => ({
          description: who,
          icon,
          label,
          value,
        }))}
        label={t("Who is it for?")}
        onChange={setUse}
        stackOnPhone={false}
        value={use}
      />
      <BottomBar>
        <BottomBarActions>
          <EnterButton
            busy={pending}
            className="w-full lg:w-auto"
            disabled={!use}
            onClick={() => use && add(material, use)}
            size="lg"
          >
            {t("Add document")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}
