# Making an explainer

A video is a folder that [`scripts/marketing/explainer/`](../../../../scripts/marketing/explainer/) turns into finished files. Skia draws the frames, so there's no browser. Three minutes take about ten minutes on a laptop. A style in 3D takes longer without a graphics card.

## Set up once

FFmpeg with `rubberband`, Python 3.12 or newer, and an environment outside the repository:

```sh
python3 -m venv ~/.cache/zoonk-explainer/venv
~/.cache/zoonk-explainer/venv/bin/pip install -r scripts/marketing/explainer/requirements.txt
mkdir -p ~/.cache/zoonk-explainer && curl -L https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/sherpa-onnx-whisper-small.tar.bz2 | tar xj -C ~/.cache/zoonk-explainer
```

The last line is the speech model (640 MB) that finds each line in a recording and checks the finished video. On Linux, the drawing also needs `libegl1`, `libgl1` and `libgl1-mesa-dri`. Pictures of the app come from the site: `pnpm site-pictures:pull`.

## The folder

Copy the example in the video's style, from `scripts/marketing/explainer/examples/`, to a folder outside the repository. Every command takes that folder.

| File         | What it is                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------- |
| `video.json` | the language, the style, the direction for the voices and the music, and the script in lines |
| `scenes.py`  | what each scene draws, in `SCENES`, `thumbnail`, and `VERTICAL` for the vertical version     |
| `audio/`     | the recordings: one per scene, one more for anyone else who speaks, the playlist's `music`   |
| `work/`      | what the commands make on the way, safe to delete                                            |
| `out/`       | `video.mp4`, `vertical.mp4`, `captions.srt` and `thumbnail.png`                              |

## Steps

Run every command from the repository's root, with that environment's Python:

```sh
~/.cache/zoonk-explainer/venv/bin/python scripts/marketing/explainer <command> <folder>
```

1. **Write the script** in `video.json`. Each line has an `id`, its `scene` and what the narrator says in `say`, with numbers in words. `caption` is how it's written when that differs ("$1,825"). `pause` is the silence after it, in seconds, and up to 0.35 the narrator's own breath takes its place. `leads` gives a scene more than 0.14 seconds before its first line.
   - Open on the problem, in the first sentence. Ask for a guess before the answer, and give it 1.6 seconds or more: from 1.5 the pause ticks like a clock and the music steps back.
   - Explain one idea per scene. Near the end, ask two or three questions to answer from memory, then say how Zoonk helps in one or two lines, true to the product.
   - Leave the last five seconds or more with room for YouTube's next video.
2. **Draw the scenes,** before paying for a recording. Without one, the lines are timed from their length. Look at them all with `stills`, then at one that moves with `render --draft --scenes intro`. More than one scene draws everything from the first to the last of them.

3. **Record** the voice and the music ([below](#record)).
4. **Finish** with `all`, which cuts the voice, mixes, writes the captions, draws the video and the thumbnail, and checks the result. `voice`, `mix`, `captions`, `render`, `thumbnail` and `check` run one step again.
5. **Look and check.** Read what `voice` and `check` flagged, open frames from every scene, and compare the captions with the script.

6. **Make [the vertical version](vertical.md)** when it's asked for, once the horizontal one is done.

## Draw a scene

A scene is `scene(canvas, t, at)`. It draws the whole frame for the moment `t`, in seconds from its start, so any frame can be drawn alone. `at("a1")` is when a line starts, `at("a1", 0.5)` is halfway through it, and `at.end("a1")` is its end. Tie every move to a line, never to a number of seconds: a new recording then moves the picture with it.

- `draw.py` has what every style shares (`text`, `slap_words`, `pose`, `counted`, `credit`), and `paper.py` has `Placed`, for paper that lands and leaves, and `Screen`, for the app's real screens. `solid.py` draws in 3D, and a style can give its `Stage` a `look` of its own. The rest is in the style's own file.
- Sounds come from the picture. A move that a style draws already marks its cue, and `cue("ding", at("c1"))` adds one. `hush(at("c1"), 0.5)` stops the music for a result that should land in silence.
- Something moves in every second, and a scene opens with its style's own transition, over the last frame of the scene before.
- What only one video needs, such as an animal or a building, stays in its `scenes.py`.

## Record

`pnpm --filter studio explainer:audio <folder>`, with the folder's full path, records the voices that are missing through AI Gateway, signed in with the Vercel login. They cost a few cents a video, and a new track about 25, so ask first when the user hasn't approved the spend. With several videos to make, write and draw them all, then ask once and record them together. To record a scene again, name it: `explainer:audio <folder> intro,quiz`, or `intro-station` for what `station` says in it. A scene whose lines changed is recorded again on the next run, since `audio/said.json` keeps the words of each one.

- **Voice:** `google/gemini-3.8-flash-tts`, voice `Charon`. The examples have the direction for English. For Portuguese:

  > Narrador brasileiro de uns 30 anos, português do Brasil nativo, sotaque neutro de São Paulo. Fala como um youtuber explicando algo a um amigo: animado, curioso, direto, com um pouco de humor, rápido, cerca de 190 palavras por minuto, com ênfase viva nos números e pausas bem curtas entre as frases. Nunca arrastado, nunca com voz de locutor. Zoonk se fala "zunk".

  Add how to say any word it could get wrong. Without the pace and "native", it comes out slow, or with a foreign accent.

- **Someone else who speaks,** such as a voice on the phone, goes in `speakers` with a `name`, `instructions` and the `lang` they speak. `phone` makes them sound like a call or a loudspeaker. Their lines have a `speaker`, and a line with `again` plays another line's recording once more, such as the same call after the lesson. The [departures board's example](../../../../scripts/marketing/explainer/examples/departures-board/video.json) has both.

- **Keep `audio/`.** The same words never come out the same twice.

- Check the [current catalog](https://ai-gateway.vercel.sh/v1/models) before changing a model.

### The playlist's track

**Reuse it.** Copy `audio/music.mp3` and the `music` part of `video.json` from any video of the playlist, whatever its language. The mix loops the track on its bars, so it fits a video of any length.

Only a playlist's first video records one, by name: `explainer:audio <folder> music`. The model is `elevenlabs/music-v2.5`, for 100 seconds, with an exact tempo in the prompt and `bpm` set to the same number, since every scene starts on a half beat.

## Another language

Copy the folder, keep `audio/music.mp3`, delete the other recordings and rewrite the script for its viewers. The scenes keep their line ids, so only the words and the facts on screen change. A subject that language doesn't have needs an equal one, with a script and scenes of its own.

## Deliver

`out/` for each language, 1080p at 30 frames a second with captions inside and beside it, and the video's folder with its `audio/` next to them, so anyone can change it later.
