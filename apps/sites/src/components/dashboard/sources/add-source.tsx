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
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { FileTextIcon, GlobeIcon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { SubscribeInvite } from "../subscribe-invite";
import { AddressField } from "./address-field";
import { useDocumentUses } from "./document-words";
import { FileDrop } from "./file-drop";
import { type Material } from "./send-document";
import { useAddDocument } from "./use-add-document";

const EXAMPLE = "shop.example.com";
const CODE_HOST = /^(?:https?:\/\/)?(?:www\.)?github\.com\//iu;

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

function useAdd() {
  const t = useExtracted();
  const router = useRouter();
  const addDocument = useAddDocument();
  const [pending, startTransition] = useTransition();

  function add(material: Material, use: DocumentUse) {
    startTransition(async () => {
      const { data: added } = await safeAsync(() => addDocument(material, use));

      if (added?.status === "alreadyAdded") {
        showErrorToast(t("{title} is already in your sources.", { title: added.title }));
      }

      if (added) {
        router.replace(`/dashboard/sources/${added.documentId}`);
      }
    });
  }

  return { add, pending };
}

/** Who it's for: that decides which lessons read it, and never changes. */
function ChooseUse({ material, onClear }: { material: Material; onClear: () => void }) {
  const t = useExtracted();
  const uses = useDocumentUses();
  const { add, pending } = useAdd();
  const [use, setUse] = useState<DocumentUse | null>(null);

  return (
    <>
      <PickedMaterial material={material} onClear={onClear} />
      <ChoiceRows
        choices={uses.map(({ icon, label, value, who }) => ({
          description: who,
          icon,
          label,
          value,
        }))}
        label={t({
          description: "[who-reads-it] Whom a document a company sends us is for.",
          message: "Who is it for?",
        })}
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
            {t("Add source")}
          </EnterButton>
        </BottomBarActions>
      </BottomBar>
    </>
  );
}

/** Another website of the company's, read at once, or a file or folder its lessons are written from. */
export function AddSource({ isOwner, subscribed }: { isOwner: boolean; subscribed: boolean }) {
  const t = useExtracted();
  const { add, pending } = useAdd();
  const [address, setAddress] = useState("");
  const [material, setMaterial] = useState<Material | null>(null);

  if (material) {
    return <ChooseUse material={material} onClear={() => setMaterial(null)} />;
  }

  return (
    <div className={cn("flex flex-col", subscribed ? "gap-3" : "gap-8")}>
      <div className="flex flex-col items-start gap-2 *:first:self-stretch">
        <AddressField
          action={t({
            description: "Reads a company's other website, to find what its page doesn't have yet.",
            message: "Read it",
          })}
          busy={pending}
          example={EXAMPLE}
          isMain
          label={t("Another website of yours")}
          note={
            subscribed
              ? undefined
              : t({
                  description:
                    "Under the field that adds another website: reading it costs nothing.",
                  message: "Adding it is free.",
                })
          }
          onAddress={(url) =>
            subscribed && CODE_HOST.test(url)
              ? setMaterial({ kind: "address", url })
              : add({ kind: "address", url }, "product")
          }
          onChange={setAddress}
        />
        {subscribed && (
          <Button
            className={cn("-ms-3", !address && "invisible")}
            disabled={pending}
            onClick={() => setMaterial({ kind: "address", url: address })}
            variant="ghost"
          >
            {t({
              description:
                "Under a website's address: it isn't for customers, so its lessons are for people applying for a job or for the company's own team.",
              message: "It’s for applicants or our team",
            })}
          </Button>
        )}
      </div>
      {subscribed ? (
        <FileDrop onPick={setMaterial} />
      ) : (
        <SubscribeInvite isOwner={isOwner} reason="sources" />
      )}
    </div>
  );
}
