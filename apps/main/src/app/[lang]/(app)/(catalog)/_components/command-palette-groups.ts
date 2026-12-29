"use client";

import { useBuddyName } from "@zoonk/learn/buddies/use-buddy-name";
import { BLOG_LINK, getMenu } from "@zoonk/learner-web/lib/menu";
import { useExtracted } from "next-intl";
import { createBrandPaletteItems } from "./command-palette-brand-items";
import { createChapterPaletteItem, createCoursePaletteItem } from "./command-palette-catalog-items";
import {
  type PaletteGroup,
  createAskPaletteItem,
  createExternalPaletteItem,
  createHelpPaletteItem,
  createLogoutPaletteItem,
  createMockPaletteItem,
  createNavigationPaletteItem,
  createPersonPaletteItem,
  createPlanChapterPaletteItem,
  createStartGoalPaletteItem,
  createSubjectPaletteItem,
} from "./command-palette-items";
import { type LearnerPalette, useLearnerPaletteGroups } from "./command-palette-learner-groups";
import { type PaletteSearchResults } from "./command-palette-plan";
import { getVisiblePaletteGroups, matchesPaletteSearch } from "./command-palette-search";
import { useSettingsPaletteItems } from "./command-palette-settings";

const MAX_MOCK_RESULTS = 6;

/** A hook, because translated labels must be read with `t("literal")` at the render boundary. */
export function usePaletteGroups({
  isLoggedIn,
  learner,
  query,
  results,
}: {
  isLoggedIn: boolean;
  learner?: LearnerPalette;
  query: string;
  results: PaletteSearchResults;
}) {
  const t = useExtracted();
  const searching = query.trim().length > 0;
  const learnerGroups = useLearnerPaletteGroups({ learner, searching });
  const fallback = useFallbackGroup({ learner, query });

  const settings = useSettingsPaletteItems(isLoggedIn);
  const accountItems = isLoggedIn ? [createLogoutPaletteItem({ label: t("Logout") })] : [];

  const catalogPages: PaletteGroup = {
    id: "pages",
    items: [
      createNavigationPaletteItem({ id: "home", label: t("Home page"), menu: getMenu("home") }),
      createNavigationPaletteItem({
        id: "courses",
        label: t("Explore courses"),
        menu: getMenu("courses"),
      }),
      createNavigationPaletteItem({ id: "brands", label: t("Brands"), menu: getMenu("brands") }),
      createNavigationPaletteItem({
        id: "start",
        label: t("Start a goal"),
        menu: getMenu("start"),
      }),
      ...(searching ? settings : []),
      ...(isLoggedIn
        ? []
        : [
            createNavigationPaletteItem({
              id: "pricing",
              label: t("Pricing"),
              menu: getMenu("pricing"),
            }),
            createNavigationPaletteItem({
              id: "login",
              label: t("Log in"),
              menu: getMenu("login"),
            }),
          ]),
    ],
    label: t("Go to"),
  };

  // A learner reaches their account and help pages from the avatar's menu: here they're found by name.
  const showsAccount = searching || !learner;

  const sendFeedback = createHelpPaletteItem({
    keywords: t({
      description:
        "Words people type to find Send feedback in the search, never shown. Keep “bug” and add the words people use in this language.",
      message: "bug, problem, report, idea, suggestion, feature request, contact",
    }),
    kind: "feedback",
    label: t("Send feedback"),
  });

  // Found by name: a phone has no keys to list, so it isn't offered before the learner types.
  const shortcuts = searching
    ? [
        createHelpPaletteItem({
          keywords: t({
            description:
              "Words people type to find Keyboard shortcuts in the search, never shown. Add the words people use in this language.",
            message: "keys, hotkeys, keyboard",
          }),
          kind: "shortcuts",
          label: t("Keyboard shortcuts"),
        }),
      ]
    : [];

  const helpItems = showsAccount
    ? [
        createExternalPaletteItem({ id: "blog", label: t("Blog"), link: BLOG_LINK }),
        sendFeedback,
        createNavigationPaletteItem({
          id: "support",
          label: t({
            description: "[support] The help area for contacting Zoonk.",
            message: "Help",
          }),
          menu: getMenu("support"),
        }),
        ...shortcuts,
      ]
    : [sendFeedback, ...shortcuts];

  const plan: PaletteGroup = {
    id: "plan",
    items: [
      ...results.plan.subjects.map((subject) => createSubjectPaletteItem(subject)),
      ...results.plan.chapters.map((chapter) =>
        createPlanChapterPaletteItem({ ...chapter, showsSubject: results.plan.showsSubject }),
      ),
    ],
    label: t("Your plan"),
  };

  const groups = getVisiblePaletteGroups({
    groups: [
      ...(learnerGroups
        ? learnerGroups.map((group) =>
            group.id === "pages" && searching
              ? { ...group, items: [...group.items, ...settings] }
              : group,
          )
        : [catalogPages]),
      ...(showsAccount ? [{ id: "account", items: accountItems, label: t("My account") }] : []),
      {
        id: "help",
        items: helpItems,
        label: showsAccount
          ? "Zoonk"
          : t({ description: "[support] The help area for contacting Zoonk.", message: "Help" }),
      },
    ],
    query,
  });

  const mocks = getVisiblePaletteGroups({
    groups: [
      {
        id: "mocks",
        items: results.mocks.map(({ blockId, number }) =>
          createMockPaletteItem({
            blockId,
            label: t("Mock exam {number}", { number: String(number) }),
          }),
        ),
        label: t("Mock exams"),
      },
    ],
    query,
  }).map((group) => ({ ...group, items: group.items.slice(0, MAX_MOCK_RESULTS) }));

  const searched: PaletteGroup[] = [
    plan,
    ...mocks,
    {
      id: "people",
      items: results.people.map((person) => createPersonPaletteItem(person)),
      label: t({ id: "peopleOnZoonk", message: "People" }),
    },
    { id: "brands", items: createBrandPaletteItems(results.brands), label: t("Brands") },
    {
      id: "catalog",
      items: listCatalogItems({ catalog: results.catalog, query }),
      label: t("In the catalog"),
    },
  ].filter((group) => group.items.length > 0);

  return [...placeSearched({ groups, searched }), ...(fallback ? [fallback] : [])];
}

/** The ones whose title says what was typed come first. */
function listCatalogItems({
  catalog,
  query,
}: {
  catalog: PaletteSearchResults["catalog"];
  query: string;
}) {
  return [
    ...catalog.courses.map((course) => createCoursePaletteItem(course)),
    ...catalog.chapters.map((chapter) =>
      createChapterPaletteItem({ chapter, showsCourse: catalog.showsCourse }),
    ),
  ].toSorted(
    (left, right) =>
      Number(matchesPaletteSearch({ query, value: right.label })) -
      Number(matchesPaletteSearch({ query, value: left.label })),
  );
}

function placeSearched({
  groups,
  searched,
}: {
  groups: PaletteGroup[];
  searched: PaletteGroup[];
}): PaletteGroup[] {
  const firstGeneral = groups.findIndex((group) => group.id === "account" || group.id === "help");

  if (firstGeneral === -1) {
    return [...groups, ...searched];
  }

  return [...groups.slice(0, firstGeneral), ...searched, ...groups.slice(firstGeneral)];
}

function useFallbackGroup({
  learner,
  query,
}: {
  learner?: LearnerPalette;
  query: string;
}): PaletteGroup | null {
  const t = useExtracted();
  const buddy = useBuddyName(learner?.buddy ?? null);
  const question = query.trim();

  if (!question) {
    return null;
  }

  const ask = learner?.canAskBuddy
    ? createAskPaletteItem({
        label: t("Ask {buddy}: “{question}”", { buddy, question }),
        meta: t("opens the chat"),
        question,
      })
    : null;

  const startGoal = createStartGoalPaletteItem({
    label: learner
      ? t("Start a new goal: “{goal}”", { goal: question })
      : t("Start a goal: “{goal}”", { goal: question }),
    prompt: question,
  });

  return {
    id: "fallback",
    items: ask ? [ask, startGoal] : [startGoal],
    label: ask
      ? t({
          description: "Heading over the option to ask the buddy the typed question.",
          message: "Ask",
        })
      : t("New goal"),
  };
}
