# Temporary: puts timers around the parts of the unknown-value sweep.
p = "apps/apple/ZoonkTests/UnknownValueTests.swift"
s = open(p).read()
old = '''        let json = try made(site, change)
        if let result = results[json] { return try result.get() }
        let result: Result<String, any Error>

        do {
          result = .success(described(try await read(json).got))
        } catch {
          result = .failure(error)
        }
'''
new = '''        var t = clock.now
        let object = contract.answer(answer.schema, site: site, change: change)
        spent[0] += t.duration(to: clock.now)
        t = clock.now
        let json = try JSONSerialization.data(
          withJSONObject: object, options: [.fragmentsAllowed, .sortedKeys])
        spent[1] += t.duration(to: clock.now)
        counts[0] += 1
        if let result = results[json] { return try result.get() }
        let result: Result<String, any Error>

        do {
          t = clock.now
          let got = try await read(json).got
          spent[2] += t.duration(to: clock.now)
          counts[1] += 1
          t = clock.now
          let text = described(got)
          spent[4] += t.duration(to: clock.now)
          bytes += json.count
          described_ += text.utf8.count
          result = .success(text)
        } catch {
          spent[3] += t.duration(to: clock.now)
          counts[2] += 1
          result = .failure(error)
        }
'''
assert s.count(old) == 1
s = s.replace(old, new)
old = "      var results: [Data: Result<String, any Error>] = [:]\n"
assert s.count(old) == 1
s = s.replace(old, old + '''      let clock = ContinuousClock()
      var spent = [Duration](repeating: .zero, count: 6)
      var counts = [0, 0, 0]
      var bytes = 0
      var described_ = 0
''')
old = "        outcomes.append((site.name, outcome))\n      }\n"
assert s.count(old) == 1
s = s.replace(old, old + '''      SweepTimes.shared.add(
        "\\(operation) \\(counts[0]) \\(counts[1]) \\(counts[2]) \\(bytes) \\(described_) "
          + spent.map { String(Double($0.components.seconds) + Double($0.components.attoseconds) / 1e18) }
          .joined(separator: " "))
''')
old = "    let outcomes = try await sweep()\n"
assert s.count(old) == 1
s = s.replace(old, '''    let clock = ContinuousClock()
    let start = clock.now
    let outcomes = try await sweep()
    SweepTimes.shared.add("whole \\(start.duration(to: clock.now))")
    SweepTimes.shared.write()
''')
s += '''
final class SweepTimes: @unchecked Sendable {
  static let shared = SweepTimes()
  private let lock = NSLock()
  private var lines: [String] = []
  func add(_ line: String) { lock.withLock { lines.append(line) } }
  func write() {
    try? lines.joined(separator: "\\n").write(
      toFile: "/tmp/sweep-times.txt", atomically: true, encoding: .utf8)
  }
}
'''
open(p, "w").write(s)
