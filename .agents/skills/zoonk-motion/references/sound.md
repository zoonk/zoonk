# Sound and haptics

One set of thirteen sounds, the same on web, iOS and Android, each with its haptic. They play live, with their spectrograms, at `/design/sounds` in the playground.

## The set

| Sound               | Plays when                                                                                        |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| `select`            | The learner picks an option: the quietest and shortest, its pitch a little different on each play |
| `right`, `miss`     | A check lands; `miss` is softer than `right` and never scolds                                     |
| `done`              | A task's Done screen, or a result's own page, opens                                               |
| `mission`           | A mission's screen, the week's rings, or a tenth of Energy                                        |
| `level`             | A level, a finished block or stage, the next level                                                |
| `fanfare`           | A milestone or a certificate                                                                      |
| `theme`             | The Trickster's intro, on a fight the learner can start                                           |
| `crack`, `knock`    | A hit on his shield; his block                                                                    |
| `shatter`, `encore` | The showdown: his shield breaking, or his laugh on a loss                                         |

A new moment takes the sound of the kind it belongs to. A new sound needs a moment none of these names, and is the user's call.

## When a sound plays

- **One sound for one event, once.** It marks what the learner's press just did: never on a reload, a revisit, Back or a result opened again, and never over itself. A story's screen plays its beat's sound as Continue first opens it.
- **It never holds anything up.** The next press works from the sound's first millisecond. A sound that isn't ready in time is dropped, never played late: a task preloads the ones it can play as it opens (`preloadSounds`).
- **Only with the learner's Sounds setting on** (on by default, in Preferences). The haptic follows the device's own setting, so it still plays with Sounds off.
- **The app's own audio wins.** While a word is spoken, a recording plays or the microphone listens, effects are dropped (`holdSounds`).
- **Nothing is said only by a sound.** With Sounds off and haptics off, every fact is on the screen.

## In code

- **The score is the source:** `packages/ui/src/lib/sound-score.ts` holds each sound's notes, haptic and pitch variation as plain data. `pnpm sounds` renders the WAVs for the three apps and writes the iOS and Android lists; a test fails when a committed file differs from a fresh render, so a sound changes in one place.
- **Every question run sounds the same.** On the web a run gives its answer controls `AnswerFeelContext` from `useQuestionRunFeel` (`@zoonk/learn/_components/answer-feel`): picks play `select`, each check `right` or `miss` once. A result's own page plays `done` as `ResultStory` opens it; a story's other screens play their beat's sound. iOS and Android follow the same rules.
- **One player per app.** On the web, `playSound(name, { silent })` (`@zoonk/ui/lib/sounds`) plays the sound and its haptic; `silent` is the learner's setting, and every caller passes it. Lint refuses `new Audio`, `new AudioContext` and `navigator.vibrate` outside the player and the speech and recording code. iOS and Android have the same player over the generated list.
- **No platform click on a tap.** The web and iPhone make no sound of their own on a tap. Since Compose 1.13, Android plays its system click on every `clickable` while Touch sounds is on, so `ZoonkTheme` turns it off for the whole app (`SoundEffectOnInteraction(enabled = false)`). A tap then plays only Zoonk's sound, and nothing with Sounds off. Android's sound for moving focus with a keyboard stays, as in every Android app.
- **The volume buttons control them, and the Sounds setting is their off switch.** They play at media volume and mix with other apps' audio. Neither Android's vibrate mode nor the iPhone's silent switch mutes them: most phones stay on one of those, and Android's system-sound volume follows the ringer, so a learner who turned the volume up still heard nothing. A word a lesson plays on its own follows the same rule on every platform; only a sound the learner asks for pauses their music.
- **On the web, an iPhone's silent switch still mutes the effects.** Safari plays Web Audio through the switch only for a page that sets `navigator.audioSession.type` to `playback`, which also pauses the learner's music, and it has no type that does one without the other. So only a sound the learner asks for sets it, such as an instrument, a rhythm's clicks or their own recording: call `useHoldPlayback` (`@zoonk/ui/hooks/use-hold-playback`) in the tap, or `useActivityAudio` in a lesson's activity. Safari refuses the microphone to a page set to `playback`, so code that opens one calls `holdMicrophone` (`@zoonk/ui/lib/audio-session`) first and lets go when it closes.
- **Loudness.** No sound is louder than `right`, and all sit well under speech. Judge a new or changed sound by ear on a phone's speaker, and by its loudness and spectrogram on the playground's page.
