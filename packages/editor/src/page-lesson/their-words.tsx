import { withoutBold } from "@zoonk/utils/bold-parts";
import { TheirChange } from "../changes/their-change";

export type Theirs = { forget: () => void; words: string } | undefined;

/** Under a field someone else changed too, whose words can take its place. */
export function TheirWords({
  onTake,
  theirs,
}: {
  onTake: (words: string) => void;
  theirs: Theirs;
}) {
  return (
    theirs && (
      <TheirChange
        onTake={() => {
          onTake(theirs.words);
          theirs.forget();
        }}
        words={withoutBold(theirs.words)}
      />
    )
  );
}
