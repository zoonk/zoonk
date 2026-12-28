import { readFileSync } from "node:fs";
const read = () => { const [user, nice, system, idle, wait] = readFileSync("/proc/stat", "utf8").split("\n")[0].trim().split(/\s+/).slice(1).map(Number); return { busy: user + nice + system, wait }; };
let last = read(), t = Date.now(); const line = []; const start = t;
setInterval(() => { const now = read(), n = Date.now(); line.push(`${Math.round((n - start) / 1000)}:${((now.busy - last.busy) / 100 / ((n - t) / 1000)).toFixed(0)}/${((now.wait - last.wait) / 100 / ((n - t) / 1000)).toFixed(0)}`); last = now; t = n; }, 1000);
process.on("SIGTERM", () => { console.log(`LABCPU ${readFileSync("/proc/cpuinfo", "utf8").match(/model name\s*: (.*)/)?.[1]} | ${line.join(" ")}`); process.exit(); });
