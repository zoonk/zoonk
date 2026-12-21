# Formats

From platform docs and creator research, November 2026. Check the platform's page when a number decides something.

## Wide, for YouTube, X, LinkedIn and the site

- 3840×2160 at 60 fps. A 4K upload gets a better YouTube encode even for people watching in 1080p.
- YouTube's end screen covers the last 5 to 20 seconds. Keep the address and the goal box clear of where you'll place its cards, or leave the end screen off a film this short.
- Thumbnail: 1280×720 PNG under 2 MB, a big face and two or three words. `--shot cover --still 0` draws it from the film's own cast. Render at `--scale 50` and reduce the wide one: `ffmpeg -i cover-000.png -vf scale=1280:720:flags=lanczos <file>`. The vertical one is already 1080×1920.

## Vertical, for Reels, TikTok and Shorts

- 1080×1920 at 60 fps, 21 to 60 seconds, rendered from the same scenes.
- Keep words inside x 120–960 and y 270–1250. The apps cover the top with tabs, the bottom with the caption and the right edge with buttons. Characters and toys may go outside.
- A link in a caption doesn't open, so the address is on screen, and in a pinned comment.
- Most people watch with sound on, but the film has to make sense with it off.

## Export

- H.264 High, yuv420p, BT.709 tags, closed GOP of half the frame rate, 2 B-frames, AAC 48 kHz. `render.mts` writes this.
- −14 LUFS integrated, −1.5 dBTP.
- With no narration there are no captions to upload. When a film has speech the viewer must follow, add an `.srt` per language.
- Deliver `post-copy.md` with each language's titles, descriptions and captions ([writing posts](../../zoonk-social-post/SKILL.md)).
