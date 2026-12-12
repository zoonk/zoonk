import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { AskTutorFace } from "./ask-tutor-face";

export type AskTutorSize = "sm" | "task";

const TASK_ASK_CLASS = cn(
  "size-11 shrink-0 px-0 lg:w-auto lg:px-4 lg:pl-2",
  "with-aside:group-data-aside/task:fixed with-aside:group-data-aside/task:right-frame with-aside:group-data-aside/task:bottom-[max(var(--spacing-frame),env(safe-area-inset-bottom))] with-aside:group-data-aside/task:w-[calc(var(--task-aside)-2*var(--spacing-frame)-1px)] with-aside:group-data-aside/task:justify-start",
);

export function AskTutorButton({
  identity,
  about,
  onClick,
  onIntent,
  size,
}: {
  identity: TutorIdentity;
  about: string;
  onClick: () => void;
  onIntent?: () => void;
  size: AskTutorSize;
}) {
  const t = useExtracted();
  const name = t("Ask {name}", { name: identity.name });

  const label = [name, about].join(" ");

  if (size === "task") {
    return (
      <Button
        aria-haspopup="dialog"
        onFocus={onIntent}
        onPointerDown={onIntent}
        onPointerEnter={onIntent}
        aria-label={label}
        className={TASK_ASK_CLASS}
        onClick={onClick}
        size="xl"
        type="button"
        variant="outline"
      >
        <AskTutorFace identity={identity} />
        <span className="truncate max-lg:hidden">{name}</span>
      </Button>
    );
  }

  return (
    <Button
      aria-haspopup="dialog"
      onFocus={onIntent}
      onPointerDown={onIntent}
      onPointerEnter={onIntent}
      aria-label={label}
      className="pl-1.5"
      onClick={onClick}
      size={size}
      type="button"
      variant="outline"
    >
      <AskTutorFace identity={identity} />
      <span className="truncate">{name}</span>
    </Button>
  );
}
