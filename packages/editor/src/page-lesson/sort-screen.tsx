"use client";

import { type ScreenOf } from "@zoonk/core/brands/lesson-drafts/draft-contract";
import { PAGE_LESSON_LIMITS } from "@zoonk/core/brands/lessons/page-lesson-limits";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { FieldError } from "@zoonk/ui/components/field";
import { ArrowRightIcon, EllipsisIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { Reveal } from "./guess-parts";
import { newCase, newGroup } from "./new-screen";
import { ShortField } from "./short-field";
import { type Tell } from "./use-problems";

type Sort = ScreenOf<"sort">;
type Case = Sort["cases"][number];
type Group = Sort["groups"][number];
type Change = Partial<Pick<Sort, "cases" | "groups" | "reveal">>;

const BARE_FIELD = "border-0 bg-transparent px-0 shadow-none focus-visible:ring-0";

function CaseCard({
  language,
  onChange,
  onMove,
  onRemove,
  others,
  row: { id, text, why },
  tell,
}: {
  language: string;
  onChange: (change: Partial<Case>) => void;
  onMove: (groupId: string) => void;
  onRemove: () => void;
  /** Where else it could go, by name or by place. */
  others: readonly { id: string; label: string }[];
  row: Case;
  tell: Tell;
}) {
  const t = useExtracted();
  const problem = tell(`cases.${id}.text`) ?? tell(`cases.${id}.why`);

  return (
    <li className="flex flex-col gap-1.5">
      <div className="has-aria-invalid:border-destructive focus-within:border-ring focus-within:ring-ring/50 flex items-start rounded-xl border ps-4 pe-1 focus-within:ring-[3px]">
        <div className="flex min-w-0 flex-1 flex-col pb-1.5">
          <ShortField
            className={BARE_FIELD}
            isWrong={Boolean(tell(`cases.${id}.text`))}
            label={t({
              description: "One of the cases people sort into groups, in a lesson.",
              message: "A case",
            })}
            language={language}
            onChange={(words) => onChange({ text: words })}
            placeholder={t({
              description:
                "Example of a case to sort, in a lesson on which invoices to follow up on.",
              message: "Two days late, first time",
            })}
            value={text}
          />
          <ShortField
            className={`${BARE_FIELD} text-muted-foreground min-h-0 py-0 text-sm`}
            isWrong={Boolean(tell(`cases.${id}.why`))}
            label={t({
              description: "Asks why a case belongs in its group, in a lesson.",
              message: "Why it goes here",
            })}
            language={language}
            onChange={(words) => onChange({ why: words })}
            placeholder={t({
              description: "Asks why a case belongs in its group, in a lesson.",
              message: "Why it goes here",
            })}
            value={why}
          />
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                aria-label={t({
                  description: "Opens what can be done with one case in a lesson.",
                  message: "More for this case",
                })}
                size="icon"
                variant="ghost"
              >
                <EllipsisIcon aria-hidden="true" />
              </Button>
            }
          />
          <DropdownMenuContent align="end">
            {others.map(({ id: groupId, label }) => (
              <DropdownMenuItem key={groupId} onClick={() => onMove(groupId)}>
                <ArrowRightIcon aria-hidden="true" />
                {t({
                  description: "Moves a case to another of the groups it can be sorted into.",
                  message: "Move to {group}",
                  values: { group: label },
                })}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={onRemove}>
              <Trash2Icon aria-hidden="true" />
              {t({
                description: "[screen] Takes a screen out of a lesson.",
                id: "takeScreenOut",
                message: "Take it out",
              })}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {problem && <FieldError>{problem}</FieldError>}
    </li>
  );
}

function useGroupExamples() {
  const t = useExtracted();

  return [
    t({
      description: "Example of a group, in a lesson on which late invoices to follow up on.",
      message: "Wait",
    }),
    t({
      description: "Example of a second group, in a lesson on which late invoices to follow up on.",
      message: "Remind them",
    }),
    t({
      description: "Example of a third group, in a lesson on which late invoices to follow up on.",
      message: "Call them",
    }),
  ];
}

export function SortScreen({
  language,
  onChange,
  screen: { cases, groups, reveal },
  tell,
}: {
  language: string;
  onChange: (change: Change) => void;
  screen: Sort;
  tell: Tell;
}) {
  const t = useExtracted();
  const examples = useGroupExamples();

  const toLabel = ({ name }: Group, index: number) =>
    name.trim() ||
    t({
      description: "A group in a lesson that has no name yet, by its place.",
      message: "group {place}",
      values: { place: String(index + 1) },
    });

  const editCase = (id: string, change: Partial<Case>) =>
    onChange({ cases: cases.map((row) => (row.id === id ? { ...row, ...change } : row)) });

  function removeGroup(id: string) {
    onChange({
      cases: cases.filter(({ groupId }) => groupId !== id),
      groups: groups.filter((group) => group.id !== id),
    });
  }

  return (
    <div className="flex flex-col gap-6">
      {groups.map((group, index) => {
        const { id, name } = group;
        const problem = tell(`groups.${id}.name`) ?? tell(`groups.${id}`);

        return (
          <section aria-label={toLabel(group, index)} className="flex flex-col gap-2" key={id}>
            <div className="flex items-start gap-1">
              <ShortField
                className="font-medium"
                isWrong={Boolean(tell(`groups.${id}.name`))}
                label={t({
                  description: "The name of a group that cases are sorted into, in a lesson.",
                  message: "Where they go",
                })}
                language={language}
                onChange={(words) =>
                  onChange({
                    groups: groups.map((row) => (row.id === id ? { ...row, name: words } : row)),
                  })
                }
                placeholder={examples[index] ?? ""}
                value={name}
              />
              {groups.length > PAGE_LESSON_LIMITS.minGroups && (
                <Button
                  aria-label={t("Take this one out")}
                  edge="end"
                  onClick={() => removeGroup(id)}
                  size="icon-lg"
                  variant="ghost"
                >
                  <XIcon aria-hidden="true" />
                </Button>
              )}
            </div>
            {problem && <FieldError>{problem}</FieldError>}
            <ul className="flex flex-col gap-2">
              {cases
                .filter(({ groupId }) => groupId === id)
                .map((row) => (
                  <CaseCard
                    key={row.id}
                    language={language}
                    onChange={(change) => editCase(row.id, change)}
                    onMove={(groupId) => editCase(row.id, { groupId })}
                    onRemove={() => onChange({ cases: cases.filter((one) => one.id !== row.id) })}
                    others={groups.flatMap((other, at) =>
                      other.id === id ? [] : [{ id: other.id, label: toLabel(other, at) }],
                    )}
                    row={row}
                    tell={tell}
                  />
                ))}
            </ul>
            {cases.length < PAGE_LESSON_LIMITS.cases && (
              <Button
                className="self-start"
                edge="start"
                icon={<PlusIcon aria-hidden="true" />}
                onClick={() => onChange({ cases: [...cases, newCase(id)] })}
                variant="ghost"
              >
                {t({
                  description: "Adds a case that people sort into this group, in a lesson.",
                  message: "Add a case",
                })}
              </Button>
            )}
          </section>
        );
      })}
      {tell("cases") && <FieldError>{tell("cases")}</FieldError>}
      {groups.length < PAGE_LESSON_LIMITS.groups && (
        <Button
          className="self-start"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => onChange({ groups: [...groups, newGroup()] })}
          variant="outline"
        >
          {t({
            description: "Adds a group that cases can be sorted into, in a lesson.",
            message: "Add a group",
          })}
        </Button>
      )}
      <Reveal
        example={t({
          description:
            "Example of what people read once they sorted late invoices by what to do about them.",
          message: "The first late one is a slip. The third is a habit.",
        })}
        onChange={(value) => onChange({ reveal: value })}
        tell={tell}
        value={reveal}
      />
    </div>
  );
}
