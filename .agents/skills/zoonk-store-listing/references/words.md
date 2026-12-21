# Writing for each market

Write each listing from the terms learners type in that market. Check local search suggestions and the goals the app supports. Even listings in the same language differ. Mexico has EXANI-II, Spain has PAU, Brazil has ENEM and Portugal has exames nacionais.

## Which words help people find Zoonk?

Each file lives under the store's `<locale>/` folder. Limits are characters except for Apple keywords.

| Store | File                    | Limit           | Used for store search | What to write                                                                           |
| ----- | ----------------------- | --------------- | --------------------- | --------------------------------------------------------------------------------------- |
| Apple | `name.txt`              | 2–30            | Yes                   | Zoonk and the market's words for what it is, such as “Zoonk: Study Plan & AI Tutor”     |
| Apple | `subtitle.txt`          | 30              | Yes                   | Local exams and goals that add to the name, such as “ENEM, inglês, concursos e mais”    |
| Apple | `keywords.txt`          | 100 UTF-8 bytes | Yes                   | Related terms missing from the two visible fields                                       |
| Apple | `promotional_text.txt`  | 170             | No                    | A concrete reason to start, visible above the description                               |
| Apple | `description.txt`       | 4,000           | No                    | A first sentence that works alone, then what studying looks like                        |
| Play  | `title.txt`             | 30              | Yes                   | The same brand and search phrase approach as Apple's name                               |
| Play  | `short_description.txt` | 80              | Yes                   | One sentence that takes the learner from a goal to a lesson                             |
| Play  | `full_description.txt`  | 4,000           | Yes                   | Expand on the short line with examples and natural search phrases, without repeating it |

[Apple search](https://developer.apple.com/app-store/search/) and [Apple's product page](https://developer.apple.com/app-store/product-page/) distinguish keyword matches from copy people read. Web search can still use the description. [Play](https://support.google.com/googleplay/android-developer/answer/9859152?hl=en) has no keyword field. Put “mock exam” where the learner takes one. A list of synonyms or repeating a phrase to hit a quota risks rejection.

## Apple keywords across languages

Plan these lists together. The same storefront can search more than one localization. [Apple's table](https://developer.apple.com/help/app-store-connect/reference/app-information/app-store-localizations/) confirms which languages it supports. Indexing can vary. Check actual searches and don't rely on Apple combining words across languages.

| Market and local listing                                                | Other Zoonk locales to check for search |
| ----------------------------------------------------------------------- | --------------------------------------- |
| United States (`en-US`)                                                 | `es-MX`, `pt-BR`, `fr-FR`, `ko`         |
| Japan (`ja`)                                                            | `en-US`                                 |
| Brazil (`pt-BR`), Portugal (`pt-PT`), Mexico (`es-MX`), Spain (`es-ES`) | `en-GB`                                 |
| France (`fr-FR`), Germany (`de-DE`), Italy (`it`), Korea (`ko`)         | `en-GB`                                 |
| Poland (`pl`), Türkiye (`tr`)                                           | `en-GB` is the default in both          |

Use each language for its own readers first. Spend spare room on distinct relevant terms. Separate entries with commas and no padding. Keep spaces inside a real phrase when the language needs them. Skip words already in the name or subtitle, duplicates, singular/plural pairs, the company and category, “app”, filler, other brands and unauthorized marks. Never imply exam sponsorship.

[App Store Connect](https://developer.apple.com/help/app-store-connect/reference/app-information/platform-version-information/) specifies more than two characters per entry and counts the whole field in bytes. Commas count too. A Japanese term can use most of the remaining bytes even when the character counter looks generous.

## Claims and subscriptions

[Apple's review rules](https://developer.apple.com/app-store/review/guidelines/#accurate-metadata) rule out unsupported claims, prices in names and references to other apps in subtitles. [Play policy](https://support.google.com/googleplay/android-developer/answer/9898842?hl=en) bars ranking claims, promotions, prices and emoji in the title, icon and developer name, and anonymous testimonials in descriptions. [Play guidance](https://support.google.com/googleplay/android-developer/answer/9866151?hl=en) also discourages testimonials and install commands in short copy and graphics.

Leave all of those out across both listings. The [marketing rules](../../zoonk-design/references/marketing-pages.md) exclude promised results, deadlines and daily minutes from words and pictures. The only use of “free” is “start free” where true in Apple's promotional text or either long description.

End each long description with a Zoonk Plus block explaining what a learner can start and what Plus adds. Check mock exams, certificates and speaking access in the build before writing. More speaking practice doesn't mean unlimited calls. Follow with the localized monthly or yearly subscription terms for that store.

- [Apple footer](../../../../apps/apple/store-listing/en-US/description.txt) covers the Apple Account charge at confirmation, automatic renewal unless canceled at least 24 hours before the period ends, and management in App Store account settings.
- [Play footer](../../../../apps/android/store-listing/en-US/full_description.txt) covers billing through Google Play, automatic renewal until canceled and cancellation in Google Play subscriptions.

Finish with working Terms of Use and Privacy Policy links in the app language, `https://www.zoonk.com/<lang>/terms` and `https://www.zoonk.com/<lang>/privacy`. Use `pt` for both Portuguese markets, for example.

## What to test after launch

Education titles cluster around “learn”, “language” and “AI”. Few of the listings sampled used “study plan”, “any goal” or “mock exam” (“simulado” in Brazil) in the title or subtitle. Test those phrases where they fit. Make AI credible by showing what it does, such as explaining why an answer was wrong.

Try Apple's custom product pages and Play's custom store listings for distinct goals such as exam prep and speaking. Test one change at a time with Product Page Optimization or Store Listing Experiments. Compare installs and first lessons by market. Use ratings as evidence only when real, current and allowed on that surface.
