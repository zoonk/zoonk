"""Writes the captions, from the script and the moment each line is said."""

WIDE = 42
LONG = 74


def _halves(words, value):
    """Splits a line at the space where `value` is lowest."""
    parts = words.split(" ")
    if len(parts) < 2:
        return [words]
    at = min(range(1, len(parts)), key=lambda i: value(" ".join(parts[:i]), parts[i - 1]))
    return [" ".join(parts[:at]), " ".join(parts[at:])]


def _middle(words):
    return lambda left, last: abs(len(left) - len(words) / 2)


def _clock(seconds):
    ms = round(seconds * 1000)
    return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"


def run(video):
    entries = []
    for i, line in enumerate(video.lines):
        words = line.get("caption", line["say"])
        begins, ends = video.said[line["id"]]
        after = video.said[video.lines[i + 1]["id"]][0] if i + 1 < len(video.lines) else video.length
        middle = _middle(words)
        near_a_pause = lambda left, last: middle(left, last) - (6 if last[-1] in ",.:?" else 0)
        parts = _halves(words, near_a_pause) if len(words) > LONG else [words]
        start = begins
        for part in parts:
            end = start + (ends - begins) * len(part) / sum(map(len, parts))
            if part is parts[-1]:
                end = min(end + 0.5, after - 0.04)
            shown = "\n".join(_halves(part, _middle(part))) if len(part) > WIDE else part
            entries.append(f"{len(entries) + 1}\n{_clock(start)} --> {_clock(end)}\n{shown}\n")
            start = end
    video.out.mkdir(exist_ok=True)
    (video.out / "captions.srt").write_text("\n".join(entries))
    print(f"{len(entries)} captions")
