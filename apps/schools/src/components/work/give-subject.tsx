"use client";

import { getGivePath } from "@/lib/school-paths";
import { type SeenClass } from "@zoonk/core/schools/day/see-class";
import { readName } from "@zoonk/core/schools/places/read-name";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { LearnLink } from "@zoonk/learn/learn-link";
import { Button } from "@zoonk/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { ChevronsUpDownIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { SubjectPicture } from "../look/picture";

/** Which subject something is given in, for whoever has a class for several. */
export function GiveSubject({
  classId,
  current,
  languages,
  subjects,
}: {
  classId: string;
  current: string;
  languages: readonly string[];
  subjects: SeenClass["subjects"];
}) {
  const t = useExtracted();
  const language = useAppLocale();
  const subject = subjects.find(({ id }) => id === current);

  if (!subject || subjects.length < 2) {
    return null;
  }

  const nameOf = ({ name }: Pick<typeof subject, "name">) =>
    readName({ language, languages: [...languages], name });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button aria-label={`${t("Subject")}, ${nameOf(subject)}`} size="lg" variant="outline" />
        }
      >
        <SubjectPicture className="size-5" languages={languages} subjectKey={subject.key} />
        {nameOf(subject)}
        <ChevronsUpDownIcon
          aria-hidden="true"
          className="text-muted-foreground"
          data-icon="inline-end"
        />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {subjects.map((one) => (
          <DropdownMenuItem
            key={one.id}
            render={
              <LearnLink
                aria-current={one.id === current ? "page" : undefined}
                href={getGivePath({ classId, subjectId: one.id })}
              />
            }
          >
            <SubjectPicture className="size-5" languages={languages} subjectKey={one.key} />
            {nameOf(one)}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
