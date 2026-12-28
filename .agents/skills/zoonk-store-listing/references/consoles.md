# Saving the store drafts

Use an agent with computer use in the owner's signed-in Chrome. Browser extensions don't reach those sessions. Confirm the app, version and locale before editing. Use only draft controls. If a change would go live on save, leave it for the owner.

## App Store Connect

- In **App Information**, select or add the localization and save the name and subtitle. A “name already used” warning can refer to a name shared with another of Zoonk's localizations. Reload and check both names and subtitles against the files. If both persisted and the warning cleared, keep them. Report a persistent conflict to the owner without renaming the app or filing a claim.
- In the editable **iOS version**, save promotional text, description and keywords for each localization. When there's none, add one with the next patch number: the release renames it to its own.
- Under **App Privacy**, the Privacy Policy URL has a separate editor for each language. Check it independently of the description links. Leave privacy responses and the optional privacy choices URL alone.

## App Store pictures

Once you've looked at every picture of a set, store it from the capture script's `<folder>`:

```sh
pnpm store:pictures <folder>/apple --from <first version with these screens>
```

The command refuses a set with a missing picture or a wrong size. The next app release that has those screens uploads what changed, waits until Apple has every file, and submits. When Apple doesn't take one, the release goes out with the current pictures and its run says why.

## Google Play Console

Open **Default store listing** for `com.zoonk`. Add a locale through **Manage languages**. Match the locale to the Play folder, since Latin American Spanish uses `es-419` here and Mexican Spanish uses `es-MX` on Apple. Enter the app name, short description and full description. Assign the [planned media](pictures.md) to the matching slots. Dimmed pictures can be inherited from the default language.

Uploads can finish out of order and Play can deduplicate assets. Check the selected thumbnails against the numbered files before choosing **Save as draft**.

## Verify what stayed saved

Reload and reopen every changed localization. Compare whole fields including the last link and internal line breaks. Play strips the trailing newline from the full description. Ignore only that final line break when comparing. Compare the saved media against your list by slot, count, language and order. Check the first tablet goal where there's no caption and play each processed video. Confirm the changes remain drafts and tell the owner what matched and what couldn't be saved.
