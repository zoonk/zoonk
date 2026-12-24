"use client";

import { endHoldAction } from "@/lib/data-actions";
import { useChange } from "@/lib/use-change";
import { type getSchoolData } from "@zoonk/core/schools/data/get-data";
import {
  ListGroup,
  ListRow,
  ListRowContent,
  ListRowDescription,
  ListRowTitle,
} from "@zoonk/learn/_components/list-group";
import { PageSection, PageSectionHeader, PageSectionTitle } from "@zoonk/learn/_components/page";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { Button } from "@zoonk/ui/components/button";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { PlusIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { HoldSheet } from "./hold-sheet";

type Data = Extract<Awaited<ReturnType<typeof getSchoolData>>, { status: "ready" }>["data"];

/** What can't be deleted for now, such as for a court case, and the end of it. */
export function Holds({
  holds,
  schoolId,
}: {
  holds: NonNullable<Data["holds"]>;
  schoolId: string;
}) {
  const t = useExtracted();
  const locale = useAppLocale();
  const { change, pending } = useChange();
  const [isAdding, setIsAdding] = useState(false);

  return (
    <PageSection>
      <PageSectionHeader>
        <PageSectionTitle>{t("Can’t be deleted yet")}</PageSectionTitle>
        <Button
          edge="end"
          icon={<PlusIcon aria-hidden="true" />}
          onClick={() => setIsAdding(true)}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t({
            description: "Keeps every record of the school from being deleted for a while.",
            message: "The whole school",
          })}
        </Button>
      </PageSectionHeader>
      {holds.length > 0 ? (
        <ListGroup>
          {holds.map(({ askedBy, id, name, until }) => (
            <ListRow className="items-center" key={id}>
              <ListRowContent>
                <ListRowTitle>{name ?? t("The whole school")}</ListRowTitle>
                <ListRowDescription>
                  {t("{who}, until {day}", {
                    day: formatIsoDate({ isoDate: until, locale, today: until, year: "always" }),
                    who: askedBy,
                  })}
                </ListRowDescription>
              </ListRowContent>
              <Button
                disabled={pending}
                edge="end"
                onClick={() => change(() => endHoldAction({ holdId: id, schoolId }))}
                size="sm"
                type="button"
                variant="ghost"
              >
                {t({
                  description: "Lets records be deleted again when their time comes.",
                  message: "End",
                })}
              </Button>
            </ListRow>
          ))}
        </ListGroup>
      ) : (
        <p className="text-muted-foreground text-sm">
          {t("Nothing is waiting for a court or a lawyer.")}
        </p>
      )}
      <HoldSheet
        onClose={() => setIsAdding(false)}
        open={isAdding}
        personId={null}
        schoolId={schoolId}
      />
    </PageSection>
  );
}
