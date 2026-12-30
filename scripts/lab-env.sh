# Lab only: the names of turbo's settings that Vercel sets, whether it forces turbo, and how fast this machine's disk writes.
env | sed -n -e 's/^\(TURBO_[A-Z_]*\)=.*/LAB set \1/p' -e 's/^\(VERCEL_ARTIFACTS_[A-Z_]*\)=.*/LAB set \1/p' -e 's/^TURBO_FORCE=\(.*\)$/LAB force is \1/p' | sort
df -h . | tail -1 | sed 's/^/LAB disk /'
dd if=/dev/zero of=lab.tmp bs=1M count=400 conv=fdatasync 2>&1 | tail -1 | sed 's/^/LAB writes /'
rm -f lab.tmp
