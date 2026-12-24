"use client";

import { EditFact } from "@/components/company/fact-sheets";
import { useWorkWords } from "@/components/company/work-words";
import { useChange } from "@/components/use-change";
import { changeCompanyAction } from "@/lib/actions/company-actions";
import { type CompanyFacts } from "@zoonk/core/teams/company/company-facts";
import { cn } from "@zoonk/ui/lib/utils";
import { type LucideIcon, MapPinIcon, PlusIcon, StoreIcon, UsersIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";

type LawFact = "place" | "size" | "work";

function FactChip({
  children,
  icon: Icon,
  isSaid = true,
  onPress,
}: {
  children: React.ReactNode;
  icon: LucideIcon;
  /** Nobody said it yet. */
  isSaid?: boolean;
  onPress: () => void;
}) {
  return (
    <button
      className={cn(
        "border-input press focus-visible:ring-ring/50 hover:bg-muted flex h-11 items-center gap-2 rounded-lg border px-3.5 text-sm font-medium outline-none focus-visible:ring-[3px]",
        isSaid && "border-foreground bg-muted ring-foreground ring-1 ring-inset",
      )}
      onClick={onPress}
      type="button"
    >
      <Icon aria-hidden="true" className="text-muted-foreground size-4" />
      {children}
    </button>
  );
}

/** What decides the list, each one a press from being put right. */
export function LawFactChips({
  company,
  facts,
  placeName,
}: {
  company: string;
  facts: CompanyFacts;
  /** The nearest place whose laws count. */
  placeName: string;
}) {
  const t = useExtracted();
  const words = useWorkWords();
  const { change, pending } = useChange();
  const [editing, setEditing] = useState<LawFact | null>(null);
  const { size, work } = facts;

  return (
    <div className="flex flex-wrap gap-2">
      <FactChip icon={MapPinIcon} onPress={() => setEditing("place")}>
        {placeName}
      </FactChip>
      <FactChip icon={UsersIcon} isSaid={size !== null} onPress={() => setEditing("size")}>
        {size === null
          ? t("How many people work there?")
          : t("{count, plural, one {# person} other {# people}}", { count: size })}
      </FactChip>
      {work.map((kind) => (
        <FactChip icon={StoreIcon} key={kind} onPress={() => setEditing("work")}>
          {words[kind]}
        </FactChip>
      ))}
      <FactChip icon={PlusIcon} isSaid={false} onPress={() => setEditing("work")}>
        {work.length > 0
          ? t({
              description:
                "[button] After what a company said it has, such as shops and forklifts: adds more.",
              message: "What else?",
            })
          : t("What does your company have?")}
      </FactChip>
      {editing && (
        <EditFact
          busy={pending}
          fact={editing}
          facts={facts}
          onClose={() => setEditing(null)}
          onSave={(changed) =>
            change(() => changeCompanyAction(company, changed), { onReady: () => setEditing(null) })
          }
        />
      )}
    </div>
  );
}
