# Human shots

A film may show the people the product is for: the felt problem (a student stuck at midnight, a tired bus ride home) and the payoff. Screens can't show that. Every screen stays a real capture.

## Rules

- **No product UI in a generated shot.** A generated phone draws an app that doesn't exist. Keep its screen facing away or out of frame, and cut to the real capture for anything the app shows.
- **No words on screen inside a shot.** Generated text comes out garbled; ask for no text, signs or logos.
- **No proof.** A generated person is never presented as a real user: no names, quotes or testimonials.
- **Silent, no visible speech,** so one set of shots serves every language under its narration.
- **Ship only what passes a designer's eye at full size.** Look for hands, faces and motion that read as fake. If no take passes, the film runs on screens alone.

## Making them

`scripts/gen-video.mjs` makes stills and clips through AI Gateway (run it from `apps/api`, like the audio scripts). The 2026-12 film used:

1. **A reference frame per person** from `openai/gpt-image-2.6-sunburst`: a documentary 35 mm photo, the phone facing away. Later shots of the same person pass that frame in `references`, so the face, hair and clothes match. Crop the 3:2 frame to 16:9 with ffmpeg before animating.
2. **Image-to-video** with `google/veo-3.1-generate-001` from that frame (`firstFrame`, 6 s, 1080p, no audio): natural motion and believable hands.
   - `bytedance/seedance-2.6` refuses a frame with a realistic person, so it can't keep one person across shots.
   - `klingai/kling-4.0` always adds audio and drew made-up UI on the phone.
   - `bytedance/seedream-5.5` stamps "AI generated" on its stills.
3. **Frames** extracted with `ffmpeg -i clip.mp4 -q:v 2 clips/<name>/%04d.jpg`, placed with `K.clip(layer, "clips/<name>", t0, t1, { from, frames, zoom })`.

Check the catalog again before the next film: models change.
