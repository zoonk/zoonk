import { PictureCard, type PictureOpen } from "@zoonk/learn/_components/picture-card";
import { EllipsisIcon } from "lucide-react";
import { useExtracted } from "next-intl";

/** How many are left out. One left out in silence is one nobody finds. */
export function useMoreWords() {
  const t = useExtracted();

  return (count: number) =>
    t({
      description:
        "[waiting] Opens the list of everything that waits for somebody, past the first ones.",
      id: "waitingMore",
      message: "{count, number} more",
      values: { count },
    });
}

/** The last card of a few, where there are more. */
export function MoreCard(
  props: Pick<React.ComponentProps<typeof PictureCard>, "chevron" | "title"> & {
    open: PictureOpen;
  },
) {
  return (
    <PictureCard
      art={
        <span className="bg-background @max-[32rem]/cover:bg-muted grid size-[70cqw] place-items-center rounded-full">
          <EllipsisIcon aria-hidden="true" className="text-muted-foreground size-[45%]" />
        </span>
      }
      {...props}
    />
  );
}
