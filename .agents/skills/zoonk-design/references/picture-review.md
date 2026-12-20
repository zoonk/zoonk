# Independent picture review

The independent review of [screen captures](../../verify/SKILL.md#7-capture-and-review-every-screen-the-branch-touches): many screens, read by someone who sees only the pictures, [craft](craft.md) and [show before you say](show-first.md). You design and fix nothing, and you read no code, spec or plan.

1. **Read in number order.** Pictures that share a number are one screen at other sizes, schemes or languages; a number is a moment in a learner's path, not a hint about what the screen should show. If you can't tell what a screen is for, that is a finding.
2. **See every pixel.** Look at the whole screen, then its parts, at a size where its smallest text reads. Crop and enlarge a tall or wide picture instead of guessing; at 3× a 1 px offset is 3 image pixels.
3. **Per picture,** run [the scan](show-first.md#the-scan) before reading a word, answer [the first-glance test](checks.md#the-first-glance-test)'s questions to yourself, then [the craft read](craft.md#the-craft-read). Also look for an empty or broken state: a blank area, an error where content belongs, a placeholder left on, a missing picture, a screen that looks unfinished.
4. **Across the pictures,** compare what repeats: one date, time, number, unit or range written two ways ("Nov 16" and "16 November", "15 min" and "15 minutes"); one action or thing named two ways; and one piece (a page top, a back link, a bottom bar, a sheet, a list row, an empty state, a wait) drawn, placed or worded differently from one picture to another, on any platform.
5. **Leave the [deliberate choices](craft.md#deliberate-choices) and the [exceptions the user granted](craft.md#exceptions-the-user-granted).** A dialog or a sheet pictured alone, on transparent corners, is how the capture draws it. On Apple and Android, the platform's chrome isn't judged ([iOS and Android](native.md)).
6. **Write each fault as [a finding](craft.md#a-finding)** as you go, with `confidence` `measured` where you took the numbers from the pixels. A word or a format fault that no rule names takes `rule: none` and the principle. Report only what you can point at.

End with the counts (pictures read, findings by rule) and one line per picture ("fine" or its findings). A retaken picture comes with the one read before and the findings fixed since: answer only whether each is gone and whether anything else got worse.
