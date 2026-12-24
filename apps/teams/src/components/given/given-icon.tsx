import {
  BookOpenIcon,
  CoffeeIcon,
  LanguagesIcon,
  ListChecksIcon,
  type LucideIcon,
  MessagesSquareIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
} from "lucide-react";

type GivenKind = "language" | "meeting" | "news" | "situation" | "task" | "training";

const ICONS: Record<GivenKind, LucideIcon> = {
  language: LanguagesIcon,
  meeting: CoffeeIcon,
  news: RefreshCwIcon,
  situation: MessagesSquareIcon,
  task: ListChecksIcon,
  training: BookOpenIcon,
};

/** What kind of thing it is. A course a law asks for has its own mark. */
export function GivenIcon({ isRequired, kind }: { isRequired: boolean; kind: GivenKind }) {
  const Icon = isRequired ? ShieldCheckIcon : ICONS[kind];
  return <Icon aria-hidden="true" />;
}
