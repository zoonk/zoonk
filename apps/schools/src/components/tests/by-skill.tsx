"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getItemPath } from "@/lib/school-paths";
import { type Credit } from "@zoonk/core/schools/library/library-contract";
import { type TestPage } from "@zoonk/core/schools/tests/get-test";
import { PageSection, PageSectionTitle } from "@zoonk/learn/_components/page";
import { ItemLine } from "@zoonk/learn/questions/item-text";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@zoonk/ui/components/tabs";
import { useExtracted, useFormatter } from "next-intl";
import { ItemCode } from "../library/item-code";
import { ListCredits } from "../library/official-text";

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

function SkillRows({ rows }: { rows: readonly Row[] }) {
  const format = useFormatter();

  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => {
        const share = row.of > 0 ? row.right / row.of : 0;

        return (
          <li
            className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem]"
            key={row.id}
          >
            <span className="max-sm:col-span-2">
              <RowName row={row} />
            </span>
            <Meter>
              <MeterFill className="bg-success" share={share} />
            </Meter>
            <span className="text-muted-foreground text-end font-mono text-xs tabular-nums">
              {format.number(share, { maximumFractionDigits: 0, style: "percent" })}
            </span>
          </li>
        );
      })}
    </ul>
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
