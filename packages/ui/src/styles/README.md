# Styles

Shared styles for all our applications.

## Usage

`globals.css` holds the theme and scans no files. Each app imports it from its own stylesheet and lists only its own folder and the packages it renders, so a page never downloads another app's classes:

```css
@import "@zoonk/ui/styles/globals.css";

@source "../";
@source "../../../../packages/ui/src";
```

## Each page's own sheet

A first visit waits for every stylesheet in the head, so a page must not block on other screens' styles. An app whose pages draw different screens (Main, and the API's sign-in pages) renders `PageStylesRoot` (`../page-styles/page-styles-root.tsx`) in its root layout, and each page renders `<PageStyles file="<its path under src/app>" />` in its shell, outside any `Suspense`. Its build writes a sheet per page from the files the page imports; a hard load blocks only on that one, and every screen's sheet loads right behind it for the pages and parts that come later. An `import()` that only loads code for a later tap (a dialog, a menu, a preload) is wrapped in `withFullStyles(() => import("…"))` (`../page-styles/full-styles.ts`): the page's sheet leaves it out, and it settles once every screen's sheet is in. `next dev` links the full sheet as usual. `pnpm perf:styles` checks every app's sheets, and with `--built` what each document of a build blocks on and preloads.

## Themes

There is one visual language. Its semantic tokens live in `globals.css`, with light and dark values; the `dark:` variant and the dark tokens follow the device's theme.

## Accessibility

Text tokens keep WCAG AA (4.5:1) on the surfaces they sit on, including their own tints (`bg-destructive/10 text-destructive-text`); the faint section labels are a quieter step that still meets AA. What each color means, and its measured contrast, is in the design skill's [color reference](../../../../.agents/skills/zoonk-design/references/color.md). With reduced motion, `globals.css` turns tw-animate-css's zoom, slide and spin into plain fades, so dialogs, menus and sheets have a calm version too. Accessibility scans run axe on the lesson player's screens and all its activities, in `packages/player`'s browser tests, in light and dark.

Everything people tap or click is at least 44 px each way (WCAG 2.2's 24 px is the floor; 44 px is our rule on touch; with a mouse a field, a row and the button beside them are 36 px, from `--control-height`), and the same scans fail on any smaller target (`findSmallTargets` in `packages/testing/src/accessibility/target-size.ts`). A control can look smaller when `hit-area` (`hit-area.css`) grows where it can be pressed, as `Button` does; form fields are as tall as `--control-height`. The exception is a target inside running text, such as a link in a sentence or a word in a passage that opens its meaning, whose height comes from the line around it.
