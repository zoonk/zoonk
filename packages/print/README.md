# @zoonk/print

What a school prints: a class plan, a worksheet and its answers, a test, an answer sheet, a report card, a class diary and cards to cut out. Each is a React component that gets its words, its paper (`a4` or `letter`) and its facts as props, so nothing here knows a country. The unused-code check wants a caller for each entry in `exports`, so add a document's line, or `./server/print-set`, with the first code that imports it.

## Print one from the browser

Import `@zoonk/print/print.css` in the app's stylesheet and put the document in `PrintArea`. The browser's print window then prints only that document, in its own paper size. `onScreen="paper"` also shows it on the page as a sheet.

```tsx
<PrintArea>
  <ClassPlan id={plan.id} lang="en" paper="letter" … />
</PrintArea>
```

Safari and Firefox don't draw page footers, so the first page always says whose it is by itself.

## Print a set as one PDF

`printSet` (`./server/print-set`) prints many documents to one PDF, for a workflow step. It fetches nothing while it prints, so a picture is a data URL.

```tsx
const { missing, pdf } = await printSet({
  items: students.map((student) => ({ content: <ReportCard … />, id: student.id })),
  lang: "pt-BR",
  title: "Boletins do 6º ano A",
});
```

- A document that can't be drawn is left out and named in `missing`: show it, or a family never gets its report card. Anything else that fails throws, so the step runs again.
- `sides: 2` starts each document on a sheet of its own.
- Load the records inside the step and return where the file is stored. A step's input and output stay in the workflow's log, which is no place for a child's marks.

The app whose workflow prints adds these files to `outputFileTracingIncludes` for `/.well-known/workflow/**`:

```ts
"../../node_modules/.pnpm/@sparticuz+chromium@*/node_modules/@sparticuz/chromium/bin/*",
"../../packages/core/src/images/fonts/**/*",
"../../packages/print/fonts/**/*",
"../../packages/print/src/print.css",
"../../packages/ui/src/styles/math.css",
```

## Accessibility

The PDF is made to PDF/UA-1. Chromium tags headings, lists, tables and pictures; `src/server/pdf-tags.ts` and `mark-decoration.ts` add what it leaves out. A new document needs one `h1`, headings in order, `scope` on a table's headers and an `alt` that says what a picture shows. Check it with [veraPDF](https://verapdf.org):

```sh
pnpm --filter @zoonk/print samples tmp/print
verapdf --flavour ua1 --format text tmp/print/*.pdf
```

`samples` prints one of each document, from invented schools in six countries. Look at every page after a change to `print.css`.
