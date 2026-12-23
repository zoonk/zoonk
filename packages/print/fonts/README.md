# Fonts for printed documents

The server that prints has no fonts, so `src/server/print-fonts.ts` gives Chromium these, then the ones Core keeps for text in pictures ([their README](../../core/src/images/fonts/README.md)) for every other script and for Japanese and Korean in bold. All are under the SIL Open Font License (`OFL.txt`).

Each weight is a file of its own: Chromium puts a variable font's letters in a PDF as drawings, which are larger and print slower.

| File                                     | From                                                                               | How                                                                            |
| ---------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| `Geist-{400,600}.ttf`                    | Core's `Geist-Variable.ttf`                                                        | `fonttools varLib.instancer --update-name-table … wght=<weight>`, kerning kept |
| `GeistMono-400.ttf`, `NotoSans*-400.ttf` | [the certificate's fonts](../../../apps/main/src/lib/certificates/fonts/README.md) | the same files                                                                 |
