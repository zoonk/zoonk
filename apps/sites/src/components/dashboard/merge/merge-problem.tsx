"use client";

import { publishEditAction } from "@/lib/dashboard/change-actions";
import { type MergeTarget } from "@zoonk/core/brands/problems/list-merge-targets";
import {
  ListGroup,
  ListRowButton,
  ListRowContent,
  ListRowTitle,
  ListRowTrailing,
} from "@zoonk/learn/_components/list-group";
import { SheetHeader } from "@zoonk/learn/_components/sheet-header";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { Button } from "@zoonk/ui/components/button";
import { Drawer, DrawerContent, DrawerPopup, DrawerTitle } from "@zoonk/ui/components/drawer";
import { Input } from "@zoonk/ui/components/input";
import { normalizeForSearch } from "@zoonk/utils/string";
import { MergeIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { countAsks } from "../asked-count";
import { useRoughNumber } from "../rough-count";
import { usePublish } from "../use-publish";

/** With fewer, everything is in sight at once. */
const SEARCH_FROM = 8;

function TargetRow({ onPick, target }: { onPick: () => void; target: MergeTarget }) {
  const toNumber = useRoughNumber();

  return (
    <ListRowButton onClick={onPick}>
      <ListRowContent>
        <ListRowTitle>{target.title}</ListRowTitle>
      </ListRowContent>
      <ListRowTrailing>{toNumber(countAsks(target))}</ListRowTrailing>
    </ListRowButton>
  );
}

function MergeDrawer({
  onClose,
  onPick,
  targets,
}: {
  onClose: () => void;
  onPick: (target: MergeTarget) => void;
  targets: MergeTarget[];
}) {
  const t = useExtracted();
  const [query, setQuery] = useState("");
  const wanted = normalizeForSearch(query);
  const found = targets.filter((target) => normalizeForSearch(target.title).includes(wanted));

  return (
    <Drawer onOpenChange={(open) => !open && onClose()} open>
      <DrawerPopup>
        <SheetHeader>
          <DrawerTitle>{t("Which one is it the same as?")}</DrawerTitle>
        </SheetHeader>
        <DrawerContent className="flex flex-col gap-3 pt-2">
          {targets.length >= SEARCH_FROM && (
            <Input
              aria-label={t("Search problems")}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t("Search…")}
              type="search"
              value={query}
            />
          )}
          <ListGroup variant="panel">
            {found.map((target) => (
              <TargetRow key={target.id} onPick={() => onPick(target)} target={target} />
            ))}
          </ListGroup>
        </DrawerContent>
      </DrawerPopup>
    </Drawer>
  );
}

/** Says that a problem is another one in other words, so both count together there. */
export function MergeProblem({
  problemId,
  targets,
}: {
  problemId: string;
  targets: MergeTarget[];
}) {
  const t = useExtracted();
  const router = useRouter();
  const { publish, publishing } = usePublish();
  const [open, setOpen] = useState(false);

  if (targets.length === 0) {
    return null;
  }

  return (
    <>
      <Button
        aria-haspopup="dialog"
        busy={publishing}
        icon={<MergeIcon aria-hidden="true" />}
        onClick={() => setOpen(true)}
        size="bar"
        variant="outline"
      >
        {t({ description: "Counts two problems that are the same as one.", message: "Merge" })}
      </Button>
      {open && (
        <MergeDrawer
          onClose={() => setOpen(false)}
          onPick={(target) => {
            setOpen(false);

            publish({
              message: t("Merged into “{title}”", { title: target.title }),
              onPublished: () => router.push(`/dashboard/problems/${target.id}`),
              save: () =>
                publishEditAction({
                  id: problemId,
                  model: "BrandProblem",
                  set: { mergedIntoId: target.id },
                  was: { mergedIntoId: null },
                }),
            });
          }}
          targets={targets}
        />
      )}
    </>
  );
}
