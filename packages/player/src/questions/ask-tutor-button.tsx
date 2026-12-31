import { type TutorIdentity } from "@zoonk/learn/conversation/tutor-identity";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { MessageCircleQuestionMarkIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { AskTutorFace } from "./ask-tutor-face";

const TASK_ASK_CLASS = cn(
  "w-[min(2.75rem,56px)] shrink-0 self-stretch px-0 lg:w-auto lg:self-center lg:px-4 lg:pl-2",
  "with-aside:group-data-aside/task:fixed with-aside:group-data-aside/task:right-frame with-aside:group-data-aside/task:bottom-[max(var(--spacing-frame),env(safe-area-inset-bottom))] with-aside:group-data-aside/task:w-[calc(var(--task-aside)-2*var(--spacing-frame)-1px)] with-aside:group-data-aside/task:justify-start",
);

export function AskTutorButton({
  identity,
  about,
  onClick,
  onIntent,
}: {
  identity: TutorIdentity;
  about: string;
  onClick: () => void;
  onIntent?: () => void;
}) {
  const t = useExtracted();
  const name = t("Ask {name}", { name: identity.name });

  return (
    <Button
      aria-haspopup="dialog"
      onFocus={onIntent}
      onPointerDown={onIntent}
      onPointerEnter={onIntent}
      aria-description={about}
      className={TASK_ASK_CLASS}
      onClick={onClick}
      size="xl"
      type="button"
      variant="outline"
    >
      <MessageCircleQuestionMarkIcon aria-hidden="true" className="lg:hidden" />
      <AskTutorFace className="max-lg:hidden" identity={identity} />
      <span className="truncate max-lg:sr-only">{name}</span>
    </Button>
  );
}
