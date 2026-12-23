import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "@zoonk/ui/components/empty";
import { UsersIcon } from "lucide-react";
import { useExtracted, useFormatter } from "next-intl";

/** Nobody to name yet, though some may already be learning without an account. */
export function NoPeople({ unnamed }: { unnamed: number }) {
  const t = useExtracted();
  const format = useFormatter();

  if (unnamed > 0) {
    return (
      <div className="flex flex-col gap-1">
        <BigQuantity>{format.number(unnamed)}</BigQuantity>
        <span className="text-muted-foreground text-sm">
          {t({
            description:
              "After a large number, on a company's list of people: how many use its page without having shared their name. Their names show here once they do.",
            message:
              "{count, plural, one {person on your page hasn’t shared their name yet} other {people on your page haven’t shared their names yet}}",
            values: { count: unnamed },
          })}
        </span>
      </div>
    );
  }

  return (
    <Empty className="flex-none">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <UsersIcon aria-hidden="true" />
        </EmptyMedia>
        <EmptyTitle>
          <h2>{t("People show here once they sign up on your page")}</h2>
        </EmptyTitle>
      </EmptyHeader>
    </Empty>
  );
}
