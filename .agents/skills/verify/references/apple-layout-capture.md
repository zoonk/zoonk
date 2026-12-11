# Layout capture for the Apple app

A Debug build measures what the shared pieces laid out (each part's frame in points, a text's first baseline, capitals and type role, each action's look), so the [alignment check](pages.md#alignment) judges the app's screens by the web's rules. The shared rows name their parts with `layoutRow` and `layoutPart` (`DesignSystem/LayoutReport.swift`); a piece that draws rows of its own names them the same way, or they aren't measured.

1. Build the Debug app as in [set up](apple.md#set-up).
2. Enable capture with `node apps/apple/scripts/layout-capture.mts --udid "$UDID" --enable`, then run `agent-device open com.zoonk.dev --udid "$UDID" --relaunch --launch-args=-ZOONK_LAYOUT_CAPTURE --launch-args=1`. Use the bound device command if your harness supplied one. Open the screen and state, and let it settle. Future Debug relaunches read the switch in the app's data. To turn capture off, remove `Documents/layout-capture/on` from that app's data container and relaunch without the flag.
3. Capture it: `node apps/apple/scripts/layout-capture.mts --udid $UDID --scenario <id> --side <before|after> --out <folder> [--screen <path or name>]`. The app draws its window once, measures that frame and returns it as the picture, so the picture and its numbers are one frame of one build. It saves `<id>.<side>.png`, adds the capture and its verdict to the folder's `alignment.json`, and prints how many parts it measured and couldn't.
4. `pnpm verify:alignment <folder>` judges the folder's captures. Its pictures go in the PR like the web's ([show the change](../../zoonk-commit/references/show-the-change.md)). A picture this capture can't take is `agent-device screenshot <file> --pixel-density <the simulator's scale>`.

Capturing the same scenario, side, screen and configuration again replaces it. One process writes a folder at a time: two captures into one folder at once can leave a picture another frame's measurement describes, so retake it.

For iPad landscape, choose a landscape orientation in Xcode's Device Hub under Device > Orientation. Wait for the layout to settle, then add `--orientation landscape` to the capture command. The script checks the app window's orientation before saving the picture. Use a distinct scenario, such as `plan-ipad-landscape`, and restore the original orientation before releasing a shared simulator.
