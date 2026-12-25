# Temporary: what the Mac experiment's jobs share.
flags="-clonedSourcePackagesDirPath $RUNNER_TEMP/apple-source-packages -onlyUsePackageVersionsFromResolvedFile -skipPackageUpdates -showBuildTimingSummary SDK_STAT_CACHE_ENABLE=NO COMPILER_INDEX_STORE_ENABLE=NO GCC_GENERATE_DEBUGGING_SYMBOLS=NO"
now() { perl -MTime::HiRes=time -e 'printf "%.1f", time'; }
since() { perl -MTime::HiRes=time -e 'printf "%.1f", time - $ARGV[0]' "$1"; }
clean() { env -i HOME="$HOME" PATH="$PATH" TMPDIR="$TMPDIR" USER="$USER" LOGNAME="$LOGNAME" DEVELOPER_DIR="$DEVELOPER_DIR" CI=true "$@"; }
show_output() { sed -i '' 's/xcodebuild -quiet -skipPackagePluginValidation/xcodebuild -skipPackagePluginValidation/' apps/apple/Makefile; }

build() {
  label=$1; shift; touch "$RUNNER_TEMP/before"; s=$(now)
  "$@" make -C apps/apple build-mac-tests XCODEBUILD_ARGUMENTS="$flags" 2>&1 | perl -MPOSIX -ne 'BEGIN{$|=1} print strftime("%H:%M:%S ", localtime), $_' > "$RUNNER_TEMP/$label.txt" || true
  echo "== build $label: $(since "$s")s; $(GITHUB_STEP_SUMMARY=/dev/null sh apps/apple/scripts/report-compiled.sh "$RUNNER_TEMP/before")"
  grep -E "BUILD (SUCCEEDED|FAILED)| error:" "$RUNNER_TEMP/$label.txt" | head -5
  perl -ne 'next unless /^(\d\d):(\d\d):(\d\d) (.*)/; $t=$1*3600+$2*60+$3; $s//=$t; if(defined $p && $t-$p>=2){printf "%4d +%3ds  %.110s\n",$p-$s,$t-$p,$l} $p=$t; $l=$4 if length $4' "$RUNNER_TEMP/$label.txt" | head -30
  sed -n '/Build Timing Summary/,$p' "$RUNNER_TEMP/$label.txt" | cut -c10-90 | grep -E "Swift|^Ld|Script|CodeSign|StatCache" | head -10 | paste -sd';' -
}

pack() { # label, zstd's options
  s=$(now); out="$RUNNER_TEMP/pack-$1.tar.zst"
  nice tar --format=pax --exclude ./Logs --exclude ./Index.noindex --exclude ./Build/ProfileData -C apps/apple/DerivedData/Make -cf - . |
    nice /usr/bin/time -l zstd $2 -q -f -o "$out" 2> "$RUNNER_TEMP/pack-$1.txt"
  echo "== pack $1 ($2): $(since "$s")s, $(du -m "$out" | cut -f1) MB, $(awk '/maximum resident/{printf "%d MB of memory", $1/1048576} / real /{printf "%s s of processor, ", $3+$5}' "$RUNNER_TEMP/pack-$1.txt")"
}

unpack() { s=$(now); mkdir -p "$RUNNER_TEMP/unpacked"; zstd -dc --long=31 "$RUNNER_TEMP/pack-$1.tar.zst" | tar -xf - -C "$RUNNER_TEMP/unpacked"; echo "== unpack $1: $(since "$s")s"; rm -rf "$RUNNER_TEMP/unpacked"; }

tests() { # label, then what runs beside them
  label=$1; shift; s=$(now)
  (make -C apps/apple run-mac-tests XCODEBUILD_ARGUMENTS="-resultBundlePath $RUNNER_TEMP/$label.xcresult" > "$RUNNER_TEMP/$label.txt" 2>&1 || echo "tests failed"; echo "== tests $label: $(since "$s")s") & running=$!
  [ $# = 0 ] || "$@"
  wait $running; tail -3 "$RUNNER_TEMP/$label.txt" | cut -c1-200
  xcrun xcresulttool get test-results tests --path "$RUNNER_TEMP/$label.xcresult" > "$RUNNER_TEMP/$label.json"
  python3 - "$RUNNER_TEMP/$label.json" <<'PY'
import json,sys,collections
rows=[]
def walk(n,suite=""):
    if n.get("nodeType")=="Test Suite": suite=n["name"]
    if n.get("nodeType")=="Test Case": rows.append((n.get("durationInSeconds") or 0,suite,n["name"],n.get("result")))
    for c in n.get("children",[]): walk(c,suite)
for n in json.load(open(sys.argv[1]))["testNodes"]: walk(n)
rows.sort(key=lambda r:-r[0]); print("tests",len(rows),"sum %.1fs"%sum(r[0] for r in rows),dict(collections.Counter(r[3] for r in rows)))
for r in rows[:14]: print("  %.2f %s / %s"%r[:3])
PY
}

sweep_profile() {
  xcodebuild -quiet test-without-building -xctestrun apps/apple/DerivedData/Make/Build/Products/*.xctestrun -destination "platform=macOS,variant=Mac Catalyst" -parallel-testing-enabled NO -only-testing:ZoonkTests/UnknownValueTests/testNewValuesReachTheScreenAsDeclared > "$RUNNER_TEMP/sweep.txt" 2>&1 & sweep=$!
  for _ in $(seq 60); do pid=$(pgrep -x Zoonk | head -1); [ -n "$pid" ] && break; sleep 1; done
  sleep 10; sudo sample "$pid" 12 -mayDie -file "$RUNNER_TEMP/sample.txt" > /dev/null 2>&1 || echo "no sample"
  wait $sweep || tail -5 "$RUNNER_TEMP/sweep.txt"
  python3 - "$RUNNER_TEMP/sample.txt" <<'PY'
import re,sys,collections
inclusive=collections.Counter(); stack=[]; total=0; tree=False
for l in open(sys.argv[1],errors="replace"):
    if l.startswith("Call graph"): tree=True; continue
    if l.startswith("Total number in stack"): break
    m=re.match(r"^([ +!:|]*)(\d+) (.*)$",l) if tree else None
    if not m: continue
    depth=len(m[1]); n=int(m[2]); name=re.sub(r"\s+\(in .*","",m[3])[:130]
    while stack and stack[-1][0]>=depth: stack.pop()
    if name not in [s[1] for s in stack]: inclusive[name]+=n
    if not stack: total+=n
    stack.append((depth,name))
print("samples",total)
for name,n in inclusive.most_common(75): print("  %6d %s"%(n,name))
text=open(sys.argv[1],errors="replace").read(); i=text.find("Sort by top of stack"); print(text[i:i+3500])
PY
}
