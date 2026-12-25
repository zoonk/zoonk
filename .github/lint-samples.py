"""Shares of a lint recording's samples by detector and by what runs with no detector on the stack."""
import collections, re, sys

checks = collections.Counter(); packages = collections.Counter(); outside = collections.Counter(); below = collections.defaultdict(collections.Counter)
total = 0; stack = None; lint = 0
KNOWN = re.compile(r"((?:com\.android\.tools\.lint\.checks|com\.zoonk\.lint|androidx\.[a-z0-9.]*lint|[a-z0-9.]*\.lint(?:\.checks|\.rules)?)\.[A-Za-z0-9_.]*?([A-Z][A-Za-z0-9_]*(?:Detector|Checker|Lint|Check)[A-Za-z0-9_]*))")
def finish(frames):
    global total, lint
    total += 1
    text = [re.sub(r"\s+line:.*", "", f) for f in frames]
    if not any("com.android.tools.lint" in f for f in text): outside["not lint: " + next((f.split("(")[0] for f in reversed(text) if "Thread" not in f and "java." not in f), "?")[:90]] += 1; return
    lint += 1
    # The outermost detector on the stack is the one lint called.
    for f in reversed(text):
        m = KNOWN.search(f)
        if m and ".client." not in m[1]:
            name = m[2].split("$")[0]; checks[name] += 1; return
    outside["lint: " + next((f.split("(")[0] for f in text if "com.android.tools.lint" in f), "?")[:110]] += 1
for line in sys.stdin:
    line = line.strip()
    if line.startswith("stackTrace = ["): stack = []
    elif stack is not None and line == "]": finish(stack); stack = None
    elif stack is not None: stack.append(line)
print("samples", total, "in lint", lint, "in a detector", sum(checks.values()))
for title, counter in (("detector", checks), ("no detector", outside)):
    print("==", title)
    for name, n in counter.most_common(60): print(f"  {100 * n / max(1, total):5.1f}%  {name}")
