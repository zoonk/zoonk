# Profiles

Someone opens a profile after one post they liked, and decides in a second whether the account is for them. The cover and the bio answer that together: a problem they have, then the first thing they'd do about it. The accounts are in [social-profiles.ts](../../../../packages/utils/src/social-profiles.ts).

## The cover

A cover is a [post picture](pictures.md) in a harder shape: two short lines, one real piece of the app, one character reacting.

- **The first line is the visitor's, the second is Zoonk's answer:** "Busy week?" "Nothing piles up." Each platform gets its own problem, the one its people arrive with: a job post on LinkedIn, a video just watched on YouTube, the fear of asking on Reddit.
- **The photo belongs to the picture.** It covers the bottom left corner, so nothing to read goes there, and on X Zu stands on it.
- **Words survive every crop.** A phone shows the same file at about 390 px wide, so the headline is the only text that has to be read there.
- **The owner's covers tell a true story of theirs,** from something they published.

Add or change one in [covers](../../../../scripts/marketing/social/covers.mts), then draw them all with the studio running:

```sh
pnpm --filter studio social:posts --covers --base http://127.0.0.1:5199 --out <folder>
```

Look at each at full size, then inside its profile: the photo on top and the crops below applied, in both languages.

## Sizes

Gathered 21 December 2026. X, Instagram and TikTok refused our reader or publish no number, so theirs come from guides that agree.

| Platform          | Cover, in pixels                                                                                                                                                                                                                                                                  | Keep words inside                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| X                 | 1500 × 500                                                                                                                                                                                                                                                                        | Clear of the photo (left 400, bottom 180) and, on a phone, of the buttons over both top corners              |
| LinkedIn Page     | 1512 × 256, up to 3 MB ([LinkedIn](https://www.linkedin.com/help/linkedin/answer/a563309)); older guides still say 1128 × 191                                                                                                                                                     | x 340–1362, y 28–200 ([ManyPixels](https://www.manypixels.co/blog/social-media-design/linkedin-banner-size)) |
| LinkedIn profile  | 1584 × 396, up to 8 MB ([LinkedIn](https://www.linkedin.com/help/linkedin/answer/a568217))                                                                                                                                                                                        | x 420–1424, y 40–356 (same guide)                                                                            |
| YouTube           | 2560 × 1440, up to 6 MB ([YouTube](https://support.google.com/youtube/answer/10456525))                                                                                                                                                                                           | The center 1544 × 423. A TV shows everything, a laptop the full-width band, a phone the center               |
| Facebook Page     | 1700 × 630, twice the 851 × 315 [Facebook](https://www.facebook.com/help/125379114252045) suggests                                                                                                                                                                                | x 290–1120, which survives its 16:9 and 2.4:1 crops from the left or the center                              |
| Reddit            | 1600 × 480 ([a guide to Reddit's own pages](https://moda.app/resources/sizes/reddit-banner))                                                                                                                                                                                      | The middle 190 px, since a laptop shows a strip of about 8:1                                                 |
| GitHub            | None: a 2000 × 600 picture opens the README, and a 1280 × 640 one, under 1 MB, is the [shared link's card](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview) |                                                                                                              |
| Threads           | Testing one, with no size published. Use X's                                                                                                                                                                                                                                      |                                                                                                              |
| Instagram, TikTok | None                                                                                                                                                                                                                                                                              |                                                                                                              |

## The words

- **Bios follow the [voice](voice.md),** and every claim is checked against the code like a post's.
- **Write one bio per platform.** Someone who follows two accounts shouldn't read the same line twice.
- **The name field is searched** on Instagram and TikTok, so it says what Zoonk is, in the store listing's words.
- **The owner's bios list where each fact comes from,** beside the text in the marketing repository.

The strictest limit found for each field, in characters. Only GitHub's comes from the platform; the others are from [LetterCounter](https://lettercounter.org/blog/social-media-character-limits-comparison/), [TypeCount](https://typecount.com/blog/social-media-character-limits), [Metricool](https://metricool.com/characters-social-media/) and [AuthoredUp](https://authoredup.com/blog/linkedin-character-limit), and Reddit's weren't confirmed.

| Platform            | Limits                                                       |
| ------------------- | ------------------------------------------------------------ |
| X                   | name 50, bio 160                                             |
| LinkedIn Page       | tagline 120, about 2,000                                     |
| LinkedIn profile    | headline 220, about 2,600                                    |
| GitHub organization | description [160](https://docs.github.com/en/rest/orgs/orgs) |
| Instagram           | name 30, bio 150                                             |
| YouTube             | description 1,000                                            |
| Threads             | bio 150                                                      |
| Reddit              | display name 100, description 500                            |
| TikTok              | name 30, bio 80                                              |
| Facebook Page       | intro 101, about 255                                         |
