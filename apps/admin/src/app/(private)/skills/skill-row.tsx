import { AdminNameCell } from "@/components/admin-name-cell";
import { AdminTableCount } from "@/components/admin-table-columns";
import { AdminTableRow } from "@/components/admin-table-row";
import { type ListedSkill } from "@/data/skills/list-skills";
import { toWords } from "@/lib/format";
import { languageName } from "@/lib/language-filter";
import { TableCell } from "@zoonk/ui/components/table";
import { FACT_SEPARATOR } from "@zoonk/utils/facts";

export function SkillRow({ skill }: { skill: ListedSkill }) {
  return (
    <AdminTableRow>
      <AdminNameCell
        href={`/skills/${skill.id}`}
        note={[
          languageName(skill.language),
          skill.level && toWords(skill.level),
          skill.visibility === "private" && "Private",
          skill.mergedIntoId && "Merged into another skill",
        ]
          .filter(Boolean)
          .join(FACT_SEPARATOR)}
        title={skill.name}
      />
      <AdminTableCount count={skill._count.lessons} one="lesson" />
      <TableCell numeric>{skill._count.items.toLocaleString("en")}</TableCell>
      <TableCell numeric>{skill._count.learnerSkills.toLocaleString("en")}</TableCell>
    </AdminTableRow>
  );
}
