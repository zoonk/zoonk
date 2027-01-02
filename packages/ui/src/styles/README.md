# Styles

Shared styles for all our applications.

## Usage

`globals.css` holds the tokens and plain rules, imports the theme (`theme.css`: Tailwind's theme, our variants and utilities, which write no rule of their own) and scans no files. Each app imports it from its own stylesheet and lists only its own folder and the packages it renders, so a page never downloads another app's classes:

```css
@import "@zoonk/ui/styles/globals.css";

@source "../";
@source "../../../../packages/ui/src";
```

`globals.css` starts from `base.css`: the theme, its neutral colors and the plain rules for text, focus and edges. A small site that draws none of our charts, subjects, fields or overlays imports `base.css` alone, as somebody's own page (`apps/people`) does.

An app visitors open lists only the kit files its code imports, so a class added to a piece it never draws doesn't reach its pages. The blog, the companies' site, people's own pages and the API's sign-in pages import `./kit.sources.css` in place of the kit's `@source`, and their `next.config.ts` writes that list before each build (`writeKitSources` in `sheet-sources.ts`); `next dev` scans the whole kit. Main and the schools app do the same for each shared package they draw with (`packages` in their `site-sheet.ts`), since `learn`, `learner-web` and `player` hold screens of our other apps, whose classes their pages would block on. Teams draws with a part of every package the learning app is made of, so its list has the files it imports from all of them (`apps/teams/site-sheet.ts`): without it, each of its pages waited for the classes of exams, plans and memory cards too.

Import the app stylesheet once in its root layout. `prose` (`typography.css`) is not in `globals.css`, since every page would block on it: import it where a long document is read, from the app stylesheet of an app made of documents (the blog) or from the stylesheet of the one component that renders one (`legal-article.css`, with `@reference`).

The app's sheet carries the classes of every piece it can draw, so a piece only some pages draw (a company's lesson, a certificate, the chat's text) keeps its one-off classes, such as `text-[7.5cqw]` or a stack of `lg:pointer-fine:` variants, in a stylesheet its component imports. Pieces a page draws together share one, since small files compress badly.

An app whose pages need very different classes splits the sheet so each page blocks only on its own, as Main does for its public site: every page blocks on `globals.css` with nothing to scan (`apps/main/src/app/base.css`), and a second sheet imports `theme.css` and generates the classes for its pages. Main has two: `utilities.css` for the app and `public-site.css` for the public pages, whose `@source` list is written before each build from what those pages import (`writeSheetSources` in `sheet-sources.ts`). Both can be loaded at once, so the app's classes sit in the later layer and decide every style, and the public site's are some of the app's in the same order.

`pnpm perf:styles` checks the sources and gzipped size of each app’s CSS, that every page of Main loads one of its two sheets, and that those two agree. With `--built <app>` it checks the CSS and font preloads in the built pages, including HTTP preload hints.

## Themes

There is one visual language. Its semantic tokens live in `base.css` and `globals.css`, with light and dark values; the `dark:` variant and the dark tokens follow the device's theme.

## Accessibility

Text tokens keep WCAG AA (4.5:1) on the surfaces they sit on, including their own tints (`bg-destructive/10 text-destructive-text`); the faint section labels are a quieter step that still meets AA. What each color means, and its measured contrast, is in the design skill's [color reference](../../../../.agents/skills/zoonk-design/references/color.md). With reduced motion, `globals.css` turns tw-animate-css's zoom, slide and spin into plain fades, so dialogs, menus and sheets have a calm version too. Accessibility scans run axe on the lesson player's screens and all its activities, in `packages/player`'s browser tests, in light and dark.

Everything people tap or click is at least 44 px each way (WCAG 2.2's 24 px is the floor; 44 px is our rule on touch; with a mouse a field, a row and the button beside them are 36 px, from `--control-height`), and the same scans fail on any smaller target (`findSmallTargets` in `packages/testing/src/accessibility/target-size.ts`). A control can look smaller when `hit-area` (`hit-area.css`) grows where it can be pressed to that height, as `Button` does; form fields are as tall as `--control-height`. Controls closer together than that, such as a row of icons or links on lines that wrap, take `hit-area-nearest`: a press between two opens the nearest. The exception is a target inside running text, such as a link in a sentence or a word in a passage that opens its meaning, whose height comes from the line around it.
