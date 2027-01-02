import { useExtracted } from "next-intl";

/** What the plan a school doesn't have adds, and what everything would come to. */
export function OtherPlanWords({
  has,
  monthly,
  name,
}: {
  has: string;
  monthly: string;
  name: string;
}) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-sm font-medium">{name}</h2>
      <p className="text-muted-foreground text-sm">{has}</p>
      <p className="text-muted-foreground text-sm">
        {t({
          description: "What a school would pay a month if it added lessons to its plan.",
          message: "{price} a month for everything",
          values: { price: monthly },
        })}
      </p>
    </div>
  );
}
