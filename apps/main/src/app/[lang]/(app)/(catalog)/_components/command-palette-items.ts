import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type AppRoute } from "@zoonk/learner-web/i18n/navigation";
import { type getMenu } from "@zoonk/learner-web/lib/menu";
import { normalizeString } from "@zoonk/utils/string";
import {
  ArrowLeftRightIcon,
  BookOpenIcon,
  KeyboardIcon,
  LayersIcon,
  LightbulbIcon,
  LogOutIcon,
  type LucideIcon,
  MessageCircleIcon,
  MessageSquareIcon,
  PackageIcon,
  PlayIcon,
  PlusIcon,
  StoreIcon,
  TimerIcon,
} from "lucide-react";
import { type ChapterPaletteItem, type CoursePaletteItem } from "./command-palette-catalog-items";

type PaletteRoute = AppRoute<ReturnType<typeof getMenu>["url"]>;

type PaletteRow = {
  /** Drawn as the buddy's face, as its tab is, in the icon's place. */
  buddy?: LearnBuddy;
  chip?: string;
  icon: LucideIcon;
  id: string;
  label: string;
  meta?: string;
  searchValue: string;
};

type NavigationPaletteItem = PaletteRow & { kind: "navigation"; url: PaletteRoute };

/** A page on another site, opened by a plain link. */
type ExternalPaletteItem = PaletteRow & { kind: "external"; url: string };

type LogoutPaletteItem = PaletteRow & { kind: "logout" };

type HelpPaletteItem = PaletteRow & { kind: "feedback" | "shortcuts" };

type GoalPaletteItem = PaletteRow & { goalId: string; kind: "goal" };

type ExplanationPaletteItem = PaletteRow & { goalId: string; kind: "explanation" };

/** The active goal's next stop, started as a tap on Today starts it. */
type ContinuePaletteItem = PaletteRow & { goalId: string; kind: "continue"; stopKey: string };

type AskPaletteItem = PaletteRow & { kind: "ask"; question: string };

type StartGoalPaletteItem = PaletteRow & { kind: "startGoal"; prompt: string };

type SubjectPaletteItem = PaletteRow & { kind: "subject"; subjectKey: string };

type PlanChapterPaletteItem = PaletteRow & {
  chapterId: string;
  kind: "planChapter";
  unit: boolean;
};

type BrandPaletteItem = PaletteRow & { brandSlug: string; kind: "brand" };

type ProductPaletteItem = PaletteRow & { brandSlug: string; kind: "product"; productSlug: string };

type MockPaletteItem = PaletteRow & { blockId: string; kind: "mockResult" };

export type PaletteItem =
  | AskPaletteItem
  | BrandPaletteItem
  | ChapterPaletteItem
  | ContinuePaletteItem
  | CoursePaletteItem
  | ExplanationPaletteItem
  | ExternalPaletteItem
  | GoalPaletteItem
  | HelpPaletteItem
  | LogoutPaletteItem
  | MockPaletteItem
  | NavigationPaletteItem
  | PlanChapterPaletteItem
  | ProductPaletteItem
  | StartGoalPaletteItem
  | SubjectPaletteItem;

export type PaletteGroup = { id: string; items: PaletteItem[]; label: string };

export function createNavigationPaletteItem({
  id,
  keywords,
  label,
  menu,
  ...extras
}: Pick<PaletteRow, "buddy" | "chip" | "meta"> & {
  id: string;
  keywords?: string;
  label: string;
  menu: { icon: LucideIcon; url: PaletteRoute };
}): NavigationPaletteItem {
  return {
    ...extras,
    icon: menu.icon,
    id,
    kind: "navigation",
    label,
    searchValue: [label, keywords].filter(Boolean).join(" "),
    url: menu.url,
  };
}

export function createExternalPaletteItem({
  id,
  label,
  link,
}: {
  id: string;
  label: string;
  link: { icon: LucideIcon; url: string };
}): ExternalPaletteItem {
  return { icon: link.icon, id, kind: "external", label, searchValue: label, url: link.url };
}

export function createBrandPaletteItem({
  id,
  name,
  slug,
}: {
  id: string;
  name: string;
  slug: string;
}): BrandPaletteItem {
  return {
    brandSlug: slug,
    icon: StoreIcon,
    id: `brand-${id}`,
    kind: "brand",
    label: name,
    searchValue: name,
  };
}

/** Many products share a name, so each says whose it is. */
export function createProductPaletteItem({
  brandName,
  brandSlug,
  id,
  name,
  slug,
}: {
  brandName: string;
  brandSlug: string;
  id: string;
  name: string;
  slug: string;
}): ProductPaletteItem {
  return {
    brandSlug,
    icon: PackageIcon,
    id: `product-${id}`,
    kind: "product",
    label: name,
    meta: brandName,
    productSlug: slug,
    searchValue: `${name} ${brandName}`,
  };
}

export function createLogoutPaletteItem({ label }: { label: string }): LogoutPaletteItem {
  return { icon: LogOutIcon, id: "logout", kind: "logout", label, searchValue: label };
}

const HELP_ITEMS = {
  feedback: { icon: MessageSquareIcon, id: "send-feedback" },
  shortcuts: { icon: KeyboardIcon, id: "keyboard-shortcuts" },
} as const;

/** Runs in place instead of opening a page; `keywords` are other words people type to find it. */
export function createHelpPaletteItem({
  keywords,
  kind,
  label,
}: {
  keywords: string;
  kind: keyof typeof HELP_ITEMS;
  label: string;
}): HelpPaletteItem {
  return { ...HELP_ITEMS[kind], kind, label, searchValue: `${label} ${keywords}` };
}

export function createGoalPaletteItem({
  keywords,
  goalId,
  label,
}: {
  goalId: string;
  label: string;
  keywords?: string;
}): GoalPaletteItem {
  return {
    goalId,
    icon: ArrowLeftRightIcon,
    id: `goal-${goalId}`,
    kind: "goal",
    label,
    searchValue: [label, keywords].filter(Boolean).join(" "),
  };
}

export function createExplanationPaletteItem({
  goalId,
  title,
}: {
  goalId: string;
  title: string;
}): ExplanationPaletteItem {
  return {
    goalId,
    icon: LightbulbIcon,
    id: `explanation-${goalId}`,
    kind: "explanation",
    label: title,
    searchValue: title,
  };
}

export function createContinuePaletteItem({
  goalId,
  label,
  meta,
  stopKey,
}: {
  goalId: string;
  label: string;
  meta?: string;
  stopKey: string;
}): ContinuePaletteItem {
  return {
    goalId,
    icon: PlayIcon,
    id: "continue",
    kind: "continue",
    label,
    meta,
    searchValue: label,
    stopKey,
  };
}

export function createAskPaletteItem({
  label,
  meta,
  question,
}: {
  label: string;
  meta?: string;
  question: string;
}): AskPaletteItem {
  return {
    icon: MessageCircleIcon,
    id: question ? "ask-question" : "ask",
    kind: "ask",
    label,
    meta,
    question,
    searchValue: label,
  };
}

export function createStartGoalPaletteItem({
  label,
  prompt,
}: {
  label: string;
  prompt: string;
}): StartGoalPaletteItem {
  return {
    icon: PlusIcon,
    id: "start-goal-prompt",
    kind: "startGoal",
    label,
    prompt,
    searchValue: label,
  };
}

export function createSubjectPaletteItem(subject: {
  key: string;
  name: string;
  shortName: string;
}): SubjectPaletteItem {
  return {
    icon: LayersIcon,
    id: `subject-${subject.key}`,
    kind: "subject",
    label: subject.name,
    searchValue: [subject.name, subject.shortName].join(" "),
    subjectKey: subject.key,
  };
}

/** Two subjects can have chapters of the same name, so the search still finds one by its subject. */
export function createPlanChapterPaletteItem(chapter: {
  chapterId: string;
  showsSubject: boolean;
  subject: string;
  title: string;
  unit: boolean;
}): PlanChapterPaletteItem {
  return {
    chapterId: chapter.chapterId,
    icon: BookOpenIcon,
    id: `plan-chapter-${chapter.chapterId}`,
    kind: "planChapter",
    label: chapter.title,
    meta: chapter.showsSubject ? chapter.subject : undefined,
    searchValue: [chapter.title, chapter.subject].join(" "),
    unit: chapter.unit,
  };
}

export function createMockPaletteItem({
  blockId,
  label,
}: {
  blockId: string;
  label: string;
}): MockPaletteItem {
  return {
    blockId,
    icon: TimerIcon,
    id: `mock-${blockId}`,
    kind: "mockResult",
    label,
    searchValue: label,
  };
}

export function getVisiblePaletteGroups({
  groups,
  query,
}: {
  groups: PaletteGroup[];
  query: string;
}) {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        matchesPaletteSearch({ query, value: getPaletteItemSearchValue(item) }),
      ),
    }))
    .filter((group) => group.items.length > 0);
}

/** A command's detail describes its destination: searching the next block's name must keep Continue available. */
export function getPaletteItemSearchValue(item: PaletteItem) {
  return [item.searchValue, "meta" in item ? item.meta : undefined].filter(Boolean).join(" ");
}

/** Accent-insensitive, as the catalog search is. */
export function matchesPaletteSearch({ query, value }: { query: string; value: string }) {
  const normalizedQuery = normalizeString(query.trim());

  if (!normalizedQuery) {
    return true;
  }

  return normalizeString(value).includes(normalizedQuery);
}
