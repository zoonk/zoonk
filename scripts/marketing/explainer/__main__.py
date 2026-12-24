"""Makes a narrated explainer from its folder.

python scripts/marketing/explainer <command> <video folder>
"""

import argparse
from pathlib import Path

COMMANDS = {
    "stills": "one picture with a few moments of every scene",
    "voice": "cut the recordings into lines and time them",
    "mix": "mix the voice, the music and the sounds",
    "captions": "write the captions",
    "render": "draw the video, with a new mix and captions when something changed",
    "thumbnail": "draw the thumbnail",
    "check": "listen to the finished video and measure it",
    "all": "everything after the recordings, in order",
}


def main():
    listed = "\n".join(f"  {name:<10} {what}" for name, what in COMMANDS.items())
    parser = argparse.ArgumentParser(
        prog="explainer", description=f"Commands:\n{listed}", formatter_class=argparse.RawDescriptionHelpFormatter
    )
    parser.add_argument("command", choices=COMMANDS, metavar="command")
    parser.add_argument("video", type=Path, help="the video's folder")
    parser.add_argument(
        "--scenes",
        default="",
        help="these scenes, such as intro,quiz (stills), or from the first to the last of them (render)",
    )
    parser.add_argument("--count", type=int, default=4, help="moments of each scene (stills)")
    parser.add_argument("--draft", action="store_true", help="fast and rough, and it runs without sound (render)")
    parser.add_argument(
        "--vertical", action="store_true", help="the version for Reels and TikTok, 1080 by 1920 (stills, render, check)"
    )
    parser.add_argument("--grid", action="store_true", help="draw the stage's coordinates over it (stills)")
    parser.add_argument("--out", type=Path, help="where to save it (stills, render)")
    given = parser.parse_args()
    if given.vertical and given.command not in ("stills", "render", "check"):
        parser.error(f"`{given.command}` has no vertical version. Use `--vertical` with stills, render or check.")
    scenes = [name for name in given.scenes.split(",") if name]

    import captions
    import check
    import mix
    import render
    import voice
    from vertical import Vertical
    from video import Video

    video = (Vertical if given.vertical else Video)(given.video, given.command not in ("voice", "all"))
    if given.command == "stills":
        render.sheet(video, scenes, given.count, given.out, given.grid)
    elif given.command == "render":
        render.run(video, scenes, given.draft, given.out)
    elif given.command == "all":
        voice.run(video)
        # The recorded voice moves every line, so the video is read again with its real times.
        video = Video(given.video)
        render.run(video)
        render.thumbnail(video)
        check.run(video)
    else:
        run = {
            "captions": captions.run,
            "check": check.run,
            "mix": mix.run,
            "thumbnail": render.thumbnail,
            "voice": voice.run,
        }
        run[given.command](video)


if __name__ == "__main__":
    main()
