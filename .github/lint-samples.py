"""Shares of a lint recording's samples by the check that ran, by lint's own phase, and by module thread."""
import collections, re, sys

CHECK = re.compile(r"^(?:com\.android\.tools\.lint\.checks\.(?!fx\.)|androidx\.[a-z0-9.]*|com\.zoonk\.[a-z0-9.]*|com\.google\.[a-z0-9.]*lint[a-z0-9.]*|dev\.[a-z0-9.]*)([A-Z]\w*)")
DRIVER = re.compile(r"^com\.android\.tools\.lint\.(?:client\.api|cli|helpers|gradle|model|detector\.api|uast|UastEnvironment|Main|LintCliClient)[\w.$]*?([A-Z]\w*)(?:\$[\w$]*)?\.([\w$<>-]+)\(")
total = lint = 0
checks, inside, phase, bare, leaf = (collections.Counter() for _ in range(5))

def finish(frames):
    global total, lint
    total += 1
    names = [f.split(" line:")[0] for f in frames]
    if not any(n.startswith("com.android.tools.lint") for n in names):
        return
    lint += 1
    check = next((m[1] for n in reversed(names) if (m := CHECK.match(n)) and not n.startswith("com.android.tools.lint.checks.infrastructure")), None)
    drivers = [f"{m[1]}.{m[2]}" for n in reversed(names) if (m := DRIVER.match(n)) and "WorkAction" not in n]
    steps = [d for d in drivers if d.startswith(("LintDriver.", "UElementVisitor.", "AsmVisitor.", "ResourceVisitor.", "LintCliClient.", "UastEnvironment", "Main."))]
    phase[" > ".join(dict.fromkeys(d.split("$")[0] for d in steps[:14] if d.split(".")[1].split("$")[0] not in ("run", "main", "analyze", "doAnalyze", "access")) )[-170:]] += 1
    if check:
        checks[check] += 1
        if any("lint.checks.fx." in n for n in names): inside[check + " in the effects analysis"] += 1
    else:
        bare[next((".".join(n.split("(")[0].split(".")[-2:]) for n in names if n.startswith("com.android.tools.lint")), "?")] += 1
        leaf[next((".".join(n.split("(")[0].split(".")[:5]) for n in names if not n.startswith(("java", "jdk", "sun", "kotlin."))), "?")] += 1

stack = None
for line in sys.stdin:
    line = line.strip()
    if line.startswith("stackTrace = ["): stack = []
    elif stack is not None and line == "]": finish(stack); stack = None
    elif stack is not None: stack.append(line)
print("samples", total, "in lint", lint, "in a check", sum(checks.values()))
for title, counter, n in (("check", checks, 45), ("in the effects analysis", inside, 10), ("lint's phases", phase, 30), ("no check: nearest lint frame", bare, 25), ("no check: nearest package", leaf, 20)):
    print("==", title)
    for name, c in counter.most_common(n): print(f"  {100 * c / max(1, lint):5.1f}%  {name}")
