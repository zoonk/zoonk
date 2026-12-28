# Saving the store drafts

Work in [a hidden window of the owner's signed-in Chrome](../../../guides/signed-in-browser.md), and split a large set between agents. In Google Play, one agent edits a listing in all its languages, because a save overwrites the listing's other languages with what its page loaded; more agents can upload files to the asset library ahead of it. In App Store Connect, two or three agents can each take their own languages of one version; six made Apple refuse pages. Confirm the app, version and locale before editing. Use only draft controls. If a change would go live on save, leave it for the owner.

## App Store Connect

- In **App Information**, select or add the localization and save the name and subtitle. A “name already used” warning can refer to a name shared with another of Zoonk's localizations. Reload and check both names and subtitles against the files. If both persisted and the warning cleared, keep them. Report a persistent conflict to the owner without renaming the app or filing a claim.
- In the editable **iOS version**, save promotional text, description, keywords and the [planned media](pictures.md) for each localization. Check the actual assignments in Media Manager. An inherited set can look complete while the locale has no images of its own.
- Under **App Privacy**, the Privacy Policy URL has a separate editor for each language. Check it independently of the description links. Leave privacy responses and the optional privacy choices URL alone.

## Google Play Console

Open **Default store listing** for `com.zoonk`. Add a locale through **Manage languages**. Match the locale to the Play folder, since Latin American Spanish uses `es-419` here and Mexican Spanish uses `es-MX` on Apple. Enter the app name, short description and full description. Assign the [planned media](pictures.md) to the matching slots and leave Video empty. Dimmed pictures can be inherited from the default language.

Uploads can finish out of order and Play can deduplicate assets. Check the selected thumbnails against the numbered files before choosing **Save as draft**.

## Verify what stayed saved

Reload and reopen every changed localization. Compare whole fields including the last link and internal line breaks. Play strips the trailing newline from the full description. Ignore only that final line break when comparing. Compare the saved media against your list by slot, count, language and order. Check the first tablet goal where there's no caption and play each processed video. Confirm the changes remain drafts and tell the owner what matched and what couldn't be saved.
