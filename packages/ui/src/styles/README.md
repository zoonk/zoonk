# Styles

Shared styles for all our applications.

## Usage

`globals.css` holds the theme and scans no files. Each app imports it from its own stylesheet and lists only its own folder and the packages it renders, so a page never downloads another app's classes:

```css
@import "@zoonk/ui/styles/globals.css";

@source "../";
@source "../../../../packages/ui/src";
```

Import the app stylesheet once in its root layout. `prose` (`typography.css`) is not in `globals.css`, since every page would block on it: import it where a long document is read, from the app stylesheet of an app made of documents (the blog) or from the stylesheet of the one component that renders one (Main's `legal-document.css`, with `@reference`). `pnpm perf:styles` checks the sources and gzipped size of each app’s CSS. With `--built <app>` it checks the CSS and font preloads in the built pages, including HTTP preload hints.

## Themes

There is one visual language. Its semantic tokens live in `globals.css`, with light and dark values; the `dark:` variant and the dark tokens follow the device's theme.

## Accessibility

Text tokens keep WCAG AA (4.5:1) on the surfaces they sit on, including their own tints (`bg-destructive/10 text-destructive-text`); the faint section labels are a quieter step that still meets AA. What each color means, and its measured contrast, is in the design skill's [color reference](../../../../.agents/skills/zoonk-design/references/color.md). With reduced motion, `globals.css` turns tw-animate-css's zoom, slide and spin into plain fades, so dialogs, menus and sheets have a calm version too. Accessibility scans run axe on the lesson player's screens and all its activities, in `packages/player`'s browser tests, in light and dark.

Everything people tap or click is at least 44 px each way (WCAG 2.2's 24 px is the floor; 44 px is our rule on touch; with a mouse a field, a row and the button beside them are 36 px, from `--control-height`), and the same scans fail on any smaller target (`findSmallTargets` in `packages/testing/src/accessibility/target-size.ts`). A control can look smaller when `hit-area` (`hit-area.css`) grows where it can be pressed, as `Button` does; form fields are as tall as `--control-height`. The exception is a target inside running text, such as a link in a sentence or a word in a passage that opens its meaning, whose height comes from the line around it.
