import Darwin
import Foundation

let gigabyte: UInt64 = 1_000_000_000
let harnesses: Set = ["agy", "claude", "codex"]
let secondsBetweenMoments = 5
let windowSeconds: UInt64 = 600

struct Limits {
  /// Main's development server alone takes 20 GB once every page has been opened, on any Mac.
  var memory = max(ProcessInfo.processInfo.physicalMemory / 3 * 2, 48 * gigabyte)
  var processes = 1000
  var written = 100 * gigabyte
}

struct Options {
  var limits = Limits()
  var logPath = NSHomeDirectory() + "/.cache/zoonk/machine-guard.log"
  /// A hook gives the agent with this process ID what its command's own output couldn't.
  let noticeFolder = NSHomeDirectory() + "/.cache/zoonk/machine-guard/notices"
  /// Tests watch only the commands this process starts, so their low limits reach nobody else's.
  var testParent: pid_t?
  var volume = NSHomeDirectory()
}

func readOptions() -> Options {
  var options = Options()
  var arguments = CommandLine.arguments.dropFirst()

  while let flag = arguments.popFirst(), let value = arguments.popFirst() {
    switch flag {
    case "--log": options.logPath = value
    case "--memory-mb": options.limits.memory = UInt64(value)! * 1_000_000
    case "--processes": options.limits.processes = Int(value)!
    case "--test-parent": options.testParent = pid_t(value)!
    case "--volume": options.volume = value
    default: fatalError("Unknown option \(flag)")
    }
  }

  return options
}

struct Key: Hashable {
  let pid: pid_t
  let startedAt: UInt64
}

struct Program {
  let coalition: UInt64
  let footprint: UInt64
  let group: pid_t
  let isAgent: Bool
  let key: Key
  let name: String
  let parent: pid_t
  let written: UInt64
}

func infoSize<Info>(_: Info) -> Int32 { Int32(MemoryLayout<Info>.size) }

func path(of pid: pid_t) -> String {
  var buffer = [CChar](repeating: 0, count: Int(MAXPATHLEN) * 4)
  proc_pidpath(pid, &buffer, UInt32(buffer.count))
  return String(cString: buffer)
}

func folder(of pid: pid_t) -> String {
  var info = proc_vnodepathinfo()
  proc_pidinfo(pid, PROC_PIDVNODEPATHINFO, 0, &info, infoSize(info))

  return withUnsafeBytes(of: info.pvi_cdir.vip_path) {
    String(cString: $0.bindMemory(to: CChar.self).baseAddress!)
  }
}

func coalition(of pid: pid_t) -> UInt64 {
  // PROC_PIDCOALITIONINFO, which the SDK's libproc.h leaves out: launchd puts an app and all it
  // starts in one coalition, and a background job stays in it after its parent exits.
  var ids = [UInt64](repeating: 0, count: 5)
  return proc_pidinfo(pid, 20, 0, &ids, 40) > 0 ? ids[0] : 0
}

func readProgram(_ pid: pid_t, options: Options) -> Program? {
  var info = proc_bsdinfo()

  guard proc_pidinfo(pid, PROC_PIDTBSDINFO, 0, &info, infoSize(info)) > 0, info.pbi_uid == getuid()
  else { return nil }

  var usage = rusage_info_v4()

  let status = withUnsafeMutablePointer(to: &usage) {
    $0.withMemoryRebound(to: rusage_info_t?.self, capacity: 1) {
      proc_pid_rusage(pid, RUSAGE_INFO_V4, $0)
    }
  }

  guard status == 0 else { return nil }

  let executable = path(of: pid)
  let name = (executable as NSString).lastPathComponent

  let isAgent =
    options.testParent.map { $0 == pid }
    ?? (harnesses.contains(name) || name.hasPrefix("T3 Code")
      || executable.contains("/claude/versions/"))

  return Program(
    coalition: coalition(of: pid),
    footprint: usage.ri_phys_footprint,
    group: pid_t(info.pbi_pgid),
    isAgent: isAgent,
    key: Key(pid: pid, startedAt: info.pbi_start_tvsec * 1_000_000 + info.pbi_start_tvusec),
    name: name,
    parent: pid_t(info.pbi_ppid),
    written: usage.ri_logical_writes)
}

func readPrograms(options: Options) -> [pid_t: Program] {
  var pids = [pid_t](repeating: 0, count: 32_000)
  let count = Int(proc_listallpids(&pids, Int32(pids.count * MemoryLayout<pid_t>.size)))

  return pids.prefix(max(count, 0)).reduce(into: [:]) { programs, pid in
    programs[pid] = readProgram(pid, options: options)
  }
}

func freeBytes(_ volume: String) -> UInt64 {
  var stats = statfs()
  return statfs(volume, &stats) == 0 ? stats.f_bavail * UInt64(stats.f_bsize) : 0
}

struct OpenFile {
  let isTerminal: Bool
  let path: String
  let size: UInt64
}

func openFile(_ descriptor: Int32, of pid: pid_t) -> OpenFile? {
  var info = vnode_fdinfowithpath()

  guard
    proc_pidfdinfo(pid, descriptor, PROC_PIDFDVNODEPATHINFO, &info, infoSize(info)) > 0,
    info.pfi.fi_openflags & UInt32(FWRITE) != 0
  else { return nil }

  let path = withUnsafeBytes(of: info.pvip.vip_path) {
    String(cString: $0.bindMemory(to: CChar.self).baseAddress!)
  }

  let isTerminal = path.hasPrefix("/dev/tty")
  let isFile = info.pvip.vip_vi.vi_type == VREG.rawValue
  guard isTerminal || isFile else { return nil }
  return OpenFile(
    isTerminal: isTerminal, path: path, size: UInt64(info.pvip.vip_vi.vi_stat.vst_size))
}

func largestOpenFile(of pids: [pid_t]) -> OpenFile? {
  pids.flatMap { pid -> [OpenFile] in
    var descriptors = [proc_fdinfo](repeating: proc_fdinfo(), count: 1024)
    let size = Int32(descriptors.count * MemoryLayout<proc_fdinfo>.size)
    let bytes = proc_pidinfo(pid, PROC_PIDLISTFDS, 0, &descriptors, size)
    let count = Int(max(bytes, 0)) / MemoryLayout<proc_fdinfo>.size
    return descriptors.prefix(count).compactMap { openFile($0.proc_fd, of: pid) }
  }
  .filter { !$0.isTerminal }
  .max { $0.size < $1.size }
}

func append(_ text: String, to path: String, creating: Bool = false) {
  let flags = O_WRONLY | O_APPEND | O_NOCTTY | O_NONBLOCK | (creating ? O_CREAT : 0)
  let file = open(path, flags, 0o644)
  guard file >= 0 else { return }
  _ = text.withCString { write(file, $0, strlen($0)) }
  close(file)
}

func notifyOwner(_ text: String) {
  let notification = Process()
  notification.executableURL = URL(fileURLWithPath: "/usr/bin/osascript")

  notification.arguments = [
    "-e", "on run argv", "-e",
    "display notification (item 1 of argv) with title \"Stopped a runaway command\"", "-e",
    "end run", text,
  ]

  try? notification.run()
}

func inGigabytes(_ bytes: UInt64) -> String {
  String(format: "%.1f GB", Double(bytes) / Double(gigabyte))
}

struct Moment {
  let at: UInt64
  let free: UInt64
  let written: [Key: UInt64]
}

struct Command {
  var agent: pid_t?
  var footprint: UInt64 = 0
  var programs: [Program] = []
}

final class Guard {
  private var commandOf: [Key: Key] = [:]
  private var history: [Moment] = []
  private let options: Options
  private var seen: [Key: UInt64] = [:]
  private var stopping: Set<Key> = []
  private var written: [Key: UInt64] = [:]

  init(options: Options) { self.options = options }

  /// Whether the last minute took a hundredth of the free space, which a busy hour of builds doesn't.
  var isDiskFillingFast: Bool {
    let free = freeBytes(options.volume)
    let lastMinute = history.suffix(60 / secondsBetweenMoments).map(\.free)
    return (lastMinute.max() ?? 0) > free + free / 100
  }

  func check() {
    let programs = readPrograms(options: options)
    let commands = groupByCommand(programs)
    countWrites(programs)

    for (key, command) in commands {
      if stopping.contains(key) {
        signal(command, SIGKILL)
      } else if let reason = problem(key, command) {
        stop(key, command, reason: reason)
      }
    }

    stopping.formIntersection(commands.keys)

    // A command's later background jobs can come back under the same key, and its count must go on
    // from what the history holds.
    written = written.filter { key, _ in
      commands[key] != nil || history.contains { $0.written[key] != nil }
    }

    remember(commands)
  }

  /// A command is what an agent started directly, with everything that came out of it.
  private func groupByCommand(_ programs: [pid_t: Program]) -> [Key: Command] {
    let agentCoalitions = Set(programs.values.filter(\.isAgent).map(\.coalition))

    let firstStarts = programs.values.reduce(into: [UInt64: UInt64]()) {
      $0[$1.coalition] = min($0[$1.coalition] ?? .max, $1.key.startedAt)
    }

    func command(of program: Program, depth: Int = 0) -> Key? {
      if let known = commandOf[program.key] { return known }
      if program.isAgent || depth > 100 { return nil }

      if let parent = programs[program.parent] {
        return parent.isAgent ? program.key : command(of: parent, depth: depth + 1)
      }

      let isApp = firstStarts[program.coalition] == program.key.startedAt
      guard agentCoalitions.contains(program.coalition), !isApp else { return nil }
      let isWatched =
        options.testParent == nil || folder(of: program.key.pid).hasPrefix(options.volume)
      // The harnesses start each command in a process group of its own.
      return isWatched ? Key(pid: program.group, startedAt: 0) : nil
    }

    commandOf = programs.values.reduce(into: [:]) { $0[$1.key] = command(of: $1) }

    return programs.values.reduce(into: [:]) { commands, program in
      guard let key = commandOf[program.key] else { return }
      commands[key, default: Command()].programs.append(program)
      commands[key]!.footprint += program.footprint

      if let parent = programs[program.parent], parent.isAgent {
        commands[key]!.agent = parent.key.pid
      }
    }
  }

  private func countWrites(_ programs: [pid_t: Program]) {
    for program in programs.values {
      guard let key = commandOf[program.key] else { continue }
      written[key, default: 0] += program.written - min(seen[program.key] ?? 0, program.written)
    }

    seen = programs.values.reduce(into: [:]) { $0[$1.key] = $1.written }
  }

  private func problem(_ key: Key, _ command: Command) -> String? {
    let limits = options.limits
    let advice = "Work on less at a time, or in smaller pieces."

    if let program = command.programs.first(where: { $0.footprint > limits.memory }) {
      return
        "\(program.name) alone was using \(inGigabytes(program.footprint)) of memory. \(advice)"
    }

    if command.footprint > limits.memory * 2 {
      return "it was using \(inGigabytes(command.footprint)) of memory in all. \(advice)"
    }

    if command.programs.count > limits.processes {
      return "it was running \(command.programs.count) programs at once. Start fewer at a time."
    }

    let free = freeBytes(options.volume)
    // With little room left, less is already too much.
    let limit = min(limits.written, free)

    // A command that rewrites its own files writes a lot and fills nothing, so the disk also has to
    // have lost it. A cleanup hides that loss from the moments before it, so any moment will do.
    let wrote = history.lazy
      .map { start in
        (lost: start.free - min(free, start.free), wrote: self.writtenSince(start, by: key))
      }
      .prefix { $0.wrote > limit }
      .first { $0.lost > $0.wrote / 2 }?
      .wrote

    guard let wrote else { return nil }

    let pids = command.programs.map(\.key.pid)

    let place =
      largestOpenFile(of: pids)
      .flatMap { $0.size > wrote / 4 ? "\($0.path) is \(inGigabytes($0.size))" : nil }
      ?? "it ran in \(folder(of: pids[0]))"

    return
      "it wrote at least \(inGigabytes(wrote)) within ten minutes and was filling the disk (\(place))."
      + " Delete what it wrote. Common causes: output that goes into a file the command also reads"
      + " (`cat *.log > all.log`), or a loop that never ends."
  }

  private func writtenSince(_ start: Moment, by key: Key) -> UInt64 {
    (written[key] ?? 0) - (start.written[key] ?? 0)
  }

  private func stop(_ key: Key, _ command: Command, reason: String) {
    let names = Set(command.programs.map(\.name)).sorted().prefix(5).joined(separator: ", ")
    let message = "The machine guard stopped this command (\(names)): \(reason)\n"

    // The command's own shell first: its error output is what the agent reads.
    let programs = command.programs.sorted { $0.key.startedAt < $1.key.startedAt }
    let output = programs.lazy.compactMap { openFile(STDERR_FILENO, of: $0.key.pid) }.first

    signal(command, SIGTERM)
    stopping.insert(key)

    if let output {
      append("\n\(message)", to: output.path)
    } else if let agent = command.agent {
      append(message, to: "\(options.noticeFolder)/\(agent)", creating: true)
    }

    let time = ISO8601DateFormatter().string(from: Date())
    append("\(time) \(key.pid) \(message)", to: options.logPath, creating: true)
    if options.testParent == nil { notifyOwner("\(names): \(reason)") }
  }

  private func signal(_ command: Command, _ number: Int32) {
    for program in command.programs { kill(program.key.pid, number) }
  }

  private func remember(_ commands: [Key: Command]) {
    let now = clock_gettime_nsec_np(CLOCK_UPTIME_RAW) / 1_000_000_000
    if let last = history.last, now - last.at < UInt64(secondsBetweenMoments) { return }
    let running = written.filter { commands[$0.key] != nil }
    history.append(Moment(at: now, free: freeBytes(options.volume), written: running))
    history.removeAll { now - $0.at > windowSeconds }
  }
}

let options = readOptions()
let machineGuard = Guard(options: options)

while true {
  // A program's writes are gone from the counters once it exits, so while the disk fills fast, look
  // often enough to see the ones a loop starts and ends within a moment.
  let isFillingFast = machineGuard.isDiskFillingFast

  for _ in 0..<(isFillingFast ? 50 : 1) {
    autoreleasepool { machineGuard.check() }
    usleep(isFillingFast ? 20_000 : 1_000_000)
  }
}
