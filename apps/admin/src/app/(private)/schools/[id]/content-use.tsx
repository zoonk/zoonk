import { AdminSection } from "@/components/admin-section";
import { AdminTableColumns } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { getContent } from "@/data/schools/schools";
import { formatUsd } from "@/lib/ai-format";
import { Meter, MeterFill } from "@zoonk/ui/components/meter";
import { TableCell } from "@zoonk/ui/components/table";
import { cn } from "@zoonk/ui/lib/utils";
import { sumOf } from "@zoonk/utils/number";
import { EditContentLimit } from "./edit-content-limit";

/** How much of what this contract may have written is gone. A full one starts nothing new. */
export async function ContentLimit({ id }: { id: string }) {
  const use = await getContent(id);

  if (!use) {
    return null;
  }

  const { contractId, isTrial, limitUsd, spentUsd } = use;

  return (
    <AdminSection
      action={
        <EditContentLimit
          contractId={contractId}
          isTrial={isTrial}
          key={limitUsd}
          limitUsd={limitUsd}
        />
      }
      title={isTrial ? "New classes and lessons" : "New classes and lessons in 12 months"}
    >
      <span className="flex max-w-xs items-center gap-4 text-sm">
        <span className="whitespace-nowrap">
          {formatUsd(spentUsd)} of {formatUsd(limitUsd, "whole")}
        </span>
        <Meter as="span" className="flex-1">
          <MeterFill
            as="span"
            className={cn(spentUsd >= limitUsd ? "bg-warning" : "bg-success")}
            share={limitUsd > 0 ? spentUsd / limitUsd : 1}
          />
        </Meter>
      </span>
    </AdminSection>
  );
}

const PIECES = [
  { align: "right" as const, label: "Items" },
  { align: "right" as const, label: "Classes" },
  { align: "right" as const, label: "In batches" },
  { align: "right" as const, label: "Lessons" },
  { align: "right" as const, label: "Cost" },
];

/** What was written on this contract, by course. Every school has it now, and only this one paid. */
export async function ContentCosts({ id }: { id: string }) {
  const { courses = [] } = (await getContent(id)) ?? {};

  if (courses.length === 0) {
    return null;
  }

  const rows = [
    ...(courses.length > 1
      ? [
          {
            batched: sumOf(courses.map(({ batched }) => batched)),
            classesUsd: sumOf(courses.map(({ classesUsd }) => classesUsd)),
            items: sumOf(courses.map(({ items }) => items)),
            key: "all",
            lessonsUsd: sumOf(courses.map(({ lessonsUsd }) => lessonsUsd)),
            name: `All ${courses.length}`,
          },
        ]
      : []),
    ...courses,
  ];

  return (
    <AdminSection title="Written on this contract">
      <AdminTableColumns
        columns={[{ label: "Course" }, ...PIECES]}
        emptyLabel="Nothing yet."
        isEmpty={false}
      >
        {rows.map(({ batched, classesUsd, items, key, lessonsUsd, name }) => (
          <AdminTableRow className={cn(key === "all" && "font-medium")} key={key}>
            <TableCell>{name}</TableCell>
            <TableCell numeric>{items.toLocaleString("en")}</TableCell>
            <TableCell numeric>{formatUsd(classesUsd)}</TableCell>
            <TableCell numeric>{batched.toLocaleString("en")}</TableCell>
            <TableCell numeric>{formatUsd(lessonsUsd)}</TableCell>
            <TableCell numeric>{formatUsd(classesUsd + lessonsUsd)}</TableCell>
          </AdminTableRow>
        ))}
      </AdminTableColumns>
    </AdminSection>
  );
}
