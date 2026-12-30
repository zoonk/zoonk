# Saving the store drafts

Work in [a hidden window of the owner's signed-in Chrome](../../../guides/signed-in-browser.md). Confirm the app, version and locale before editing. Use only draft controls. If a change would go live on save, leave it for the owner.

## App Store Connect

- In **App Information**, select or add the localization and save the name and subtitle. A “name already used” warning can refer to a name shared with another of Zoonk's localizations. Reload and check both names and subtitles against the files. If both persisted and the warning cleared, keep them. Report a persistent conflict to the owner without renaming the app or filing a claim.
- In the editable **iOS version**, save promotional text, description and keywords for each localization. When there's none, add one with the next patch number: the app release renames it to its own.
- Under **App Privacy**, the Privacy Policy URL has a separate editor for each language. Check it independently of the description links. Leave privacy responses and the optional privacy choices URL alone.

## App Store pictures

`apps/apple/store-listing/<locale>/pictures` holds what the page shows: ten screenshots each for `iphone`, `ipad` and `duo`, `header.png` and `search.png`, from the capture script's `<folder>/apple/<locale>/default/`. Clones keep them as pointers: `git lfs pull --include apps/apple/store-listing --exclude ""`.

1. Replace the files in the pull request that changes them. Look at every one.
2. Once a release has them, run `gh workflow run apps-pictures.yml --ref <tag>` and give the owner its link to approve. It uploads what Apple lacks, puts the set on the next version's page, takes videos off it and submits nothing. While a version is in review the page can't change, so run it once that version is live. When it stops halfway, run the failed job again: the page stays one Apple accepts.
3. The next app release shows them.

## Google Play Console

Open **Default store listing** for `com.zoonk`. Add a locale through **Manage languages**. Match the locale to the Play folder, since Latin American Spanish uses `es-419` here and Mexican Spanish uses `es-MX` on Apple. Enter the app name, short description and full description. Assign the [planned media](pictures.md) to the matching slots and leave Video empty. Dimmed pictures can be inherited from the default language.

One agent edits a listing, in all its languages: a save overwrites the others with what its page loaded. Agents can take a listing each, and more can upload files to the shared asset library ahead of them.

Uploads can finish out of order and Play can deduplicate assets. Check the selected thumbnails against the numbered files before choosing **Save as draft**.

**Save as draft** keeps changes inside the listing, where nothing can send them. Once a listing is right in every language, choose **Next** to its **Review** page, answer the AI question with **Don't label assets** (our pictures are app screens and drawings our code makes, never an image model's) and choose **Save**. The changes then wait in **Publishing overview** until the owner has them sent for review. No app release is needed, but approving one ([apps-submit.yml](../../../../.github/workflows/apps-submit.yml)) sends everything waiting there along with the app, so save only what's true of that version.

## Verify what stayed saved

Reload and reopen every changed localization. Compare whole fields including the last link and internal line breaks. Play strips the trailing newline from the full description. Ignore only that final line break when comparing. Compare the saved media against your list by slot, count, language and order. Check the first tablet goal where there's no caption. Confirm the changes remain drafts and tell the owner what matched and what couldn't be saved.
