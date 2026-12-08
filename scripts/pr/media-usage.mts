/** `pnpm pr:media`'s help. */
export const USAGE = `Usage: pnpm pr:media check <body.md> [--root <dir>] [--manifests <dir>]...
       pnpm pr:media tiles [<dir>]
       pnpm pr:media read --by <reader> [--scan <file.json>] [--findings <file.json>]
                          [--gone <finding id>]... [--still <finding id>]... [<dir>]
       pnpm pr:media sketch [--to <dir>] <sketch.png> <after picture>...
       pnpm pr:media resolve <finding id> (--fixed <commit> | --issue <number> | --not-a-fault <why>
                                           | --exception <who granted it>) [<dir>]
       pnpm pr:media closed [<dir>]
       pnpm pr:media pending --platform <android|apple> [--to <dir>] <file>...
       pnpm pr:media before --platform <web|android|apple> --source <where> [--to <dir>] <file>...
       pnpm pr:media adopt <before|after> [--to <dir>] <render.json>...
       pnpm pr:media device --platform <android|apple> --device <udid|serial> --name <shot> [--agent-device <command>] [--to <dir>]
       pnpm pr:media device-section <picture>...

Checks the pictures a PR body shows and the after captures collected for the PR.

  check    fails when a picture in the body has no capture record with its bytes; when an after
           picture's build is unknown, has uncommitted changes, or predates a change by the PR to
           what draws it (files its web build compiled, an Android render's app and the fixtures
           its build reads, or else its app or packages/); when an after picture has no read or an
           unresolved finding; when a phone picture's read has no scan answer; when a screen
           the reader found new has no recorded sketch, or when the body includes a sketch;
           when an after capture's alignment.json fails a layout
           relationship, couldn't measure one, or misses a required scenario; and when a native
           picture is still pending.
           A device picture appears only in the section device-section prints for it, and the
           body holds that text exactly once between blank lines; otherwise the check prints the
           section to paste. Every image GitHub draws from image syntax is checked, wherever
           it's nested; the check compares text and doesn't police what else the body says.
           Picture paths are relative to --root (the
           body's folder by default). Each picture's capture.json is looked for in its folder and
           every folder above it. All after captures in those manifests, under tmp/pr-media,
           and under each --manifests folder are checked even when the body omits them. For
           other capture roots, pass --manifests. Exits non-zero on any failure.
  tiles    cuts every after picture under <dir> still to read into original-size tiles and writes
           <dir>/read/READ.md, the reader's sheet: the scan of each phone picture on a squint
           copy it writes (what the eye lands on, the free lines, rules V1 to V3), a blind pass
           (pictures, numbers, words), then the sort against the before pictures. A retake,
           whose pixels changed since its read, gets only a check of the findings that read left
           against the picture read before, which it keeps, and the scan again. It names the phone pictures
           with no before and no sketch.
  read     records a read on every after picture under <dir> that owes one: the findings in the
           --findings file, a JSON array of { "file", "text", "rule", "before", "misleads" } with
           files as READ.md lists them, sorted by the reader after its blind pass, or none. A
           phone picture needs its scan answer in the --scan file, a JSON array of { "file",
           "first", "freeLines", "new" }: what the eye lands on, each free line's words, and
           whether no before picture shows the screen. Two or more free lines need a V3 finding.
           A retake's read answers each finding READ.md lists for it: --gone <id> closes one the
           retake no longer shows as fixed by the retake's build, and --still <id> keeps one open;
           <id>@<picture> answers for one picture of a finding several share. A finding gone
           from a retake of the same build is refused: nothing fixed it.
  sketch   records the picture pnpm design:sketch drew of a screen before it was built, for the
           after pictures named: READ.md shows it beside them for the read, and the check fails
           a screen the reader found new until one is recorded, or if the PR body includes a
           sketch. --to is tmp/pr-media/sketch by default.
  resolve  closes a finding: fixed in a commit; filed in an issue, when the before picture shows
           it too, or no rule names it and it doesn't mislead a learner; not a fault, with the
           rule, choice or capture fault that explains it; or an exception the agent that owns the PR records.
           A V1 to V3 finding the before picture doesn't show closes only fixed or by an
           exception: an explanation of the screen never closes it.
  closed   prints the PR body's list of the findings under <dir> closed without a fix.
  pending  records native after pictures with neither a capture nor a device record; they keep
           failing the check as pending.
  device   takes an after picture from a booted simulator (--device its udid) or emulator (its
           adb serial) that no capture can take, such as an Android sheet over its page. Open
           the app first with agent-device. The tool captures the active display through that
           command and refuses invalid PNGs. Pass the bound T3 command path as --agent-device
           when using T3 Code. Use
           --name saying what it shows (its caption, written as literal words; a caption that
           would hold an @name, a #number, a GH-number or an issue's URL, which GitHub links
           even escaped, is refused, whether from --name, the device's name or the build's
           version) and --to a folder whose path holds only letters and digits of any script,
           /, ., - and _, the path a body writes for an image. It takes the
           picture itself and records the installed build as the device reports it: a
           simulator's Debug build stamp must be this checkout's head, built clean, and its
           commit is recorded; an emulator's app carries no commit (a value that changes every
           commit would cost every incremental Debug build), so its version and install time are
           recorded and its caption says "build not verified". It refuses an emulator app
           installed before the head's last change to apps/android or packages/, or with that
           code uncommitted. A web page in a phone-sized browser is a web capture: take it with
           pnpm pr:capture. Nothing measures its layout. --to is tmp/pr-media/device by default.
  device-section prints the PR body's section for the device pictures named, each once, in the
           order the body shows them: the heading "On a device (layout not measured)" and the pictures
           three to a table, each with what it shows and what was verified. Paste it as it is.
  before   records existing before pictures and where they came from; they pass, since a before
           picture's build isn't checked. --to is tmp/pr-media/registered by default for both.
  adopt    puts measured Apple or Android renders into a capture folder as the check reads them: each picture
           beside its <name>.json from its native layout capture, its record in capture.json
           with the build it came from, and its layout in alignment.json. --to is
           tmp/pr-media/<platform>/<side> by default.

<dir> is tmp/pr-media by default, where pnpm pr:capture writes. After read or resolve there, the
before-and-after section is written again once the check passes.`;
