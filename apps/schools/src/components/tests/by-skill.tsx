"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getItemPath } from "@/lib/library-paths";
import { type Credit } from "@zoonk/core/schools/library/library-contract";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Button } from "@zoonk/ui/components/button";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@zoonk/ui/components/tabs";
import { useExtracted, useFormatter } from "next-intl";
import { useState } from "react";
import { ItemCode } from "../library/item-code";
import { ListCredits } from "../library/official-text";

/** A list this long is read whole. A longer one starts with its first few. */
const FEW = 8;
const SHOWN = 6;

type Row = {
  code?: string | null;
  credit: Credit | null;
  id: string;
  /** Null for one with no page of its own. */
  itemId: string | null;
  name: string;
  of: number;
  right: number;
};

function RowName({ row: { code, itemId, name } }: { row: Row }) {
  const words = (
    <>
      {code && (
        <span className="text-muted-foreground me-2">
          <ItemCode>{code}</ItemCode>
        </span>
      )}
      <ItemLine text={name} />
    </>
  );

  // An exam's own words can take four lines. The rest is a press away.
  const shape = "line-clamp-2 leading-snug";

  return itemId ? (
    <SchoolLink
      className={`${shape} focus-visible:ring-ring/50 rounded-sm outline-none hover:underline focus-visible:ring-[3px]`}
      href={getItemPath({ itemId })}
    >
      {words}
    </SchoolLink>
  ) : (
    <span className="leading-snug">{words}</span>
  );
}

function getShare({ of, right }: Pick<Row, "of" | "right">): number {
  return of > 0 ? right / of : 0;
}

/** What the class knows least first, and the rest a press away: an exam's list is as long as the exam. */
function SkillRows({ rows }: { rows: readonly Row[] }) {
  const t = useExtracted();
  const format = useFormatter();
  const [showsAll, setShowsAll] = useState(false);
  const inOrder = rows.toSorted((a, b) => getShare(a) - getShare(b));
  const shown = showsAll || rows.length <= FEW ? inOrder : inOrder.slice(0, SHOWN);

  return (
    <div className="flex flex-col items-start gap-5">
      <ul className="flex w-full flex-col gap-4">
        {shown.map((row) => (
          <li
            className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem]"
            key={row.id}
          >
            <span className="max-sm:col-span-2">
              <RowName row={row} />
            </span>
            <Meter>
              <MeterFill className="bg-success" share={getShare(row)} />
            </Meter>
            <span className="text-muted-foreground text-end font-mono text-xs tabular-nums">
              {format.number(getShare(row), { maximumFractionDigits: 0, style: "percent" })}
            </span>
          </li>
        ))}
      </ul>
      {shown.length < rows.length && (
        <Button onClick={() => setShowsAll(true)} size="sm" variant="outline">
          {t("Show all {count, number}", { count: rows.length })}
        </Button>
      )}
    </div>
  );
}

/**
 * What the class knows of what was asked, by skill, by the curriculum's codes or by an official exam's. A test
 * made from an exam opens on that exam's.
 */
export function BySkill({
  exam,
  lists,
  mayOpen,
  skills,
}: Pick<TestPage, "exam" | "lists" | "skills"> & {
  /** Whether this person has the library, where a code says all it asks. */
  mayOpen: boolean;
}) {
  const t = useExtracted();

  if (skills.length === 0) {
    return null;
  }

  const bySkill = skills.map(({ skillId, ...skill }) => ({
    ...skill,
    credit: null,
    id: skillId,
    itemId: null,
  }));

  if (lists.length === 0) {
    return (
      <PageSection className="gap-4">
        <PageSectionTitle>{t("By skill")}</PageSectionTitle>
        <SkillRows rows={bySkill} />
      </PageSection>
    );
  }

  const byList = lists.map(({ name, rows }) => ({
    key: name ?? "curriculum",
    name:
      name ?? t({ description: "The official curriculum a class follows.", message: "Curriculum" }),
    rows: rows.map(({ itemId, title, ...row }) => ({
      ...row,
      id: itemId ?? title,
      itemId: mayOpen ? itemId : null,
      name: title,
    })),
  }));

  const own = {
    key: "skill",
    name: t({
      description: "Reads a test's results by what each question asks.",
      message: "Skills",
    }),
    rows: bySkill,
  };

  const views = exam ? [...byList, own] : [own, ...byList];

  return (
    <Tabs className="gap-4" defaultValue={views[0]?.key}>
      <TabsList aria-label={t("By skill")}>
        {views.map(({ key, name }) => (
          <TabsTrigger key={key} value={key}>
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      {views.map(({ key, rows }) => (
        <TabsContent className="flex flex-col gap-4" key={key} value={key}>
          <SkillRows rows={rows} />
          <ListCredits items={rows} />
        </TabsContent>
      ))}
    </Tabs>
  );
}
