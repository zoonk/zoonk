/**
 * T3 Code's theme variables first, the browser's own colors when the page is opened on its own.
 * Nothing sticky and no inner scrolling, so the page reads the same inside a thread's frame.
 */
export const PAGE_STYLE = `
:root { color-scheme: light dark; --zr-fg: var(--foreground, CanvasText); --zr-muted: var(--muted-foreground, GrayText); --zr-border: var(--border, color-mix(in srgb, CanvasText 18%, transparent)); --zr-card: var(--card, color-mix(in srgb, CanvasText 3%, Canvas)); --zr-good: var(--success, #1f8a4c); --zr-bad: var(--destructive, #c2410c); --zr-accent: var(--primary, CanvasText); --zr-on-accent: var(--primary-foreground, Canvas); --zr-code: var(--code-background, color-mix(in srgb, CanvasText 8%, transparent)); --zr-radius: var(--radius, 10px); }
* { box-sizing: border-box; }
body { margin: 0; color: var(--zr-fg); font: 15px/1.55 var(--font-sans, system-ui, sans-serif); }
.read { max-width: 980px; margin: 0 auto; padding: 4px 0 24px; }
h2 { font-size: 19px; line-height: 1.3; margin: 2px 0 6px; }
h4 { font-size: 15px; margin: 0 0 6px; }
p { margin: 0 0 8px; }
ul, ol { margin: 0 0 8px; padding-left: 20px; }
code, pre, .math { font-family: var(--font-mono, ui-monospace, monospace); font-size: 13px; }
code { background: var(--zr-code); padding: 1px 4px; border-radius: 4px; }
pre { background: var(--zr-code); padding: 8px 10px; border-radius: 8px; white-space: pre-wrap; overflow-wrap: anywhere; margin: 0 0 8px; }
pre code { background: none; padding: 0; }
table { border-collapse: collapse; margin: 0 0 8px; font-size: 14px; }
th, td { border: 1px solid var(--zr-border); padding: 4px 8px; text-align: left; vertical-align: top; }
blockquote { margin: 0 0 8px; padding: 6px 10px; border-left: 3px solid var(--zr-border); }
details > summary { cursor: pointer; color: var(--zr-muted); }
button { font: inherit; color: inherit; cursor: pointer; border: 1px solid var(--zr-border); background: transparent; border-radius: var(--zr-radius); padding: 8px 12px; }
button.primary, button[aria-pressed="true"] { background: var(--zr-accent); color: var(--zr-on-accent); border-color: var(--zr-accent); }
button.link { border: 0; padding: 0 4px; color: var(--zr-muted); text-decoration: underline; }
textarea, select { width: 100%; font: inherit; color: inherit; background: transparent; border: 1px solid var(--zr-border); border-radius: 8px; padding: 8px; }
label { display: block; margin: 0 0 8px; }
.eyebrow, .meta, .rowlabel, .tag, .label { color: var(--zr-muted); font-size: 13px; }
.lede { color: var(--zr-muted); }
.tag, .label { font-weight: 600; margin: 8px 0 4px; }
.title, .question { font-weight: 600; }
.dots { display: flex; flex-wrap: wrap; gap: 6px; margin: 8px 0 12px; }
.dots button { min-width: 36px; padding: 4px 10px; }
.dots button[aria-current="true"] { border-color: var(--zr-accent); border-width: 2px; }
.dots button.done::after { content: " ✓"; }
.must { border: 1px solid var(--zr-border); border-radius: var(--zr-radius); padding: 8px 12px; margin: 8px 0 12px; }
.must > summary { color: var(--zr-fg); font-weight: 600; }
.input { margin: 8px 0; }
.switch { display: none; gap: 6px; margin: 0 0 8px; }
.row { margin: 0 0 14px; }
.rowlabel { font-weight: 600; text-transform: uppercase; letter-spacing: .03em; font-size: 12px; margin: 0 0 4px; }
.note { margin: 0 0 6px; font-size: 14px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; align-items: start; }
.side { background: var(--zr-card); border: 1px solid var(--zr-border); border-radius: var(--zr-radius); padding: 10px 12px; min-width: 0; overflow-wrap: anywhere; }
.card-top { display: flex; justify-content: space-between; align-items: center; margin: 0 0 6px; }
.badge { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 999px; font-weight: 700; font-size: 12px; background: var(--zr-code); }
.flag { margin-left: auto; padding: 2px 10px; font-size: 13px; color: var(--zr-muted); }
.options { list-style: none; padding: 0; display: grid; gap: 6px; }
.options li { display: flex; gap: 8px; border: 1px solid var(--zr-border); border-radius: 8px; padding: 6px 8px; }
.options li.right { border-color: var(--zr-good); }
.mark { font-weight: 700; color: var(--zr-muted); }
.right > .mark { color: var(--zr-good); }
.why { color: var(--zr-muted); font-size: 14px; margin: 2px 0 0; }
.steps { display: grid; gap: 6px; }
.math { display: inline-block; background: var(--zr-code); border-radius: 6px; padding: 2px 8px; margin-top: 3px; }
.pic, .extra { border: 1px dashed var(--zr-border); border-radius: 8px; padding: 8px; margin: 8px 0; font-size: 14px; }
.item { border-top: 1px solid var(--zr-border); padding: 8px 0 0; margin: 8px 0 0; }
.item:first-child { border-top: 0; margin-top: 0; padding-top: 0; }
.ideas { list-style: none; padding: 0; display: grid; gap: 6px; }
.ideas li { border-left: 3px solid var(--zr-border); padding-left: 8px; }
.items { list-style: none; padding: 0; }
.field { margin: 0 0 8px; }
.rejected { color: var(--zr-bad); font-weight: 600; }
.picture { display: block; width: 100%; height: auto; border-radius: 8px; background: var(--zr-code); }
.vote { border-top: 1px solid var(--zr-border); margin-top: 16px; padding-top: 14px; }
.q { font-weight: 600; font-size: 16px; }
.choices { display: flex; flex-wrap: wrap; gap: 8px; margin: 0 0 12px; }
.choices button { flex: 1 1 120px; font-weight: 600; padding: 12px; }
.flags { list-style: none; padding: 0; display: grid; gap: 6px; }
.flags li { border: 1px solid var(--zr-bad); border-radius: 8px; padding: 6px 8px; font-size: 14px; }
.flag-form { border: 1px solid var(--zr-border); border-radius: 8px; padding: 10px; margin: 0 0 10px; }
.flag-form .choices label { font-weight: 400; flex: 1 1 200px; }
.actions { display: flex; gap: 12px; align-items: center; }
.next, .copy, .now-b { margin-top: 8px; }
.summary li.missing { color: var(--zr-muted); }
.answer { font-family: var(--font-mono, ui-monospace, monospace); font-size: 12px; }
.picture { cursor: zoom-in; }
.case.zoom .switch { display: flex; }
.case.zoom .pair { grid-template-columns: 1fr; }
.case.zoom[data-show="A"] .side[data-side="B"], .case.zoom[data-show="B"] .side[data-side="A"] { display: none; }
.case.zoom[data-show="A"] .switch [data-show="A"], .case.zoom[data-show="B"] .switch [data-show="B"] { background: var(--zr-accent); color: var(--zr-on-accent); }
.case.zoom .picture { cursor: zoom-out; }
.listen { border-top: 1px solid var(--zr-border); padding-top: 12px; margin-top: 12px; }
.clip { display: flex; align-items: center; gap: 10px; margin: 0 0 8px; }
.clip audio { flex: 1; min-width: 0; }
@media (max-width: 640px) {
  .pair { grid-template-columns: 1fr; }
  .case:not(.short) .switch { display: flex; }
  .case:not(.short)[data-show="A"] .side[data-side="B"], .case:not(.short)[data-show="B"] .side[data-side="A"] { display: none; }
  .case:not(.short)[data-show="A"] .switch [data-show="A"], .case:not(.short)[data-show="B"] .switch [data-show="B"] { background: var(--zr-accent); color: var(--zr-on-accent); }
  .case[data-show="B"] .now-b { display: none; }
}
@media (min-width: 641px) { .now-b { display: none; } }
.short .now-b { display: none; }
`;
