import Observation
import SwiftUI
import XCTest

@testable import Zoonk

/// Main's board sweep (`check-keeps-place.browser.test.tsx`): every board main's preview plays,
/// the language boards whose words the learner places included, answered with the miss main's
/// sweep holds (`ZoonkTests/Fixtures/activity-boards.json`, written by
/// `pnpm --filter apple fixtures:boards`), keeps every piece of text that was on its screen in
/// place when that miss is checked, and keeps its size. The board draws the right state on what is
/// already there; the words a check adds go to the bar or to Explain.
///
/// It runs at the default text size, at a large size on a narrow phone and at an accessibility
/// size, with the preview's misses and a few more (`scripts/activity-boards.mts`), and the code
/// runner on our servers with its runs refused for the day, after a miss and with a right answer
/// standing. A piece holds still across and down, and keeps its width, so a mark arriving beside a
/// field's unit shows as the field narrowing.
///
/// Named exceptions, as on main: the process order's steps and the timeline's events move into
/// place on purpose, and a pattern table's last column on a phone puts the right form beside a wrong
/// one. The argument builder, the guitar chord, the molecule builder and the SQL playground keep
/// their right state in Explain, so they hold still like the rest. Match pairs are judged pair by
/// pair, so their check is the last pair's, and they hold still too.
@MainActor
final class BoardCheckKeepsPlaceTests: XCTestCase {
  private static let movesOnPurpose: [String: (JSONValue) -> Set<String>] = [
    // The steps slide into the right order, in a list that keeps its size.
    "activity-processOrder": { texts($0["steps"], "text") },
    // The events land on their real dates on the line, which keeps its size.
    "activity-timeline": { texts($0["events"], "label") },
    // A wrong ending stays in its cell, struck through, with the right form beside it.
    "activity-patternTable": { texts($0["rows"], "answer").union(texts($0["rows"], "form")) },
  ]

  /// A labeled diagram's wrong spot puts the right name beside the struck one, and where the two
  /// don't fit on the spot's line, the right name goes under it and the row grows by that name's
  /// lines and the gap above them, measured at the size swept. Every spot is checked: a right one
  /// keeps its size, a wrong one grows by only that, and only with large text, where the two can
  /// fail to fit; the rest moves down only by what the wrong rows above it grew.
  private static let rowsAtCheck: [String: (JSONValue, LessonAnswer) -> [Row]] = [
    "activity-labeledDiagram": { fields, missed in
      guard case .activity(let answer) = missed, case .array(let parts) = fields["parts"] else {
        return []
      }

      let placed = answer.pairs ?? [:]
      return parts.enumerated().map { index, part in
        let key = String(index + 1)
        let label: String? = if case .string(let text) = part["label"] { text } else { nil }
        return Row(prefix: "Spot \(key):", correction: placed[key] != label ? label : nil)
      }
    }
  ]

  /// A cause-effect chain adds the links the learner missed under theirs, as dashed rows, and a code
  /// trace logs the predictions its screen isn't asking, so the board grows below what was on the
  /// screen and moves none of it.
  private static let growsBelowAtCheck: Set<String> = [
    "activity-causeEffectChain", "activity-codeTracer", "activity-codeTracer-input",
  ]

  func testAMissedCheckKeepsWhatWasOnTheScreenInPlace() async throws {
    try await readsWhatVoiceOverReads()
    let boards = try Self.boards()
    XCTAssertGreaterThan(boards.count, 40, "The fixtures lost their boards")
    var failures: [String] = []

    // The rhythm tapper's sound check stored as skipped, as for a learner who skipped it, so the
    // tapper shows its board rather than the check.
    let delayKey = "rhythmDeviceDelay"
    let storedDelay = UserDefaults.standard.string(forKey: delayKey)
    UserDefaults.standard.set("skipped", forKey: delayKey)
    defer { UserDefaults.standard.set(storedDelay, forKey: delayKey) }

    let sizes: [(DynamicTypeSize, width: CGFloat?)] = [
      (.large, nil), (.xxxLarge, 320), (.accessibility3, nil),
    ]

    for (size, width) in sizes {
      for board in boards {
        failures += try await moves(board, size: size, width: width)
      }
    }

    XCTAssert(failures.isEmpty, failures.joined(separator: "\n"))
  }

  private func moves(_ board: Board, size: DynamicTypeSize, width: CGFloat?) async throws
    -> [String]
  {
    let fields: JSONValue?
    var isLanguage = false
    switch board.step.content {
    case .activity(let content):
      guard ActivityRendererRegistry.app.renderer(for: content.template) != nil else { return [] }
      fields = content.payload["fields"]
    case .check:
      fields = nil
    case .language:
      // At an accessibility size the screen stacks, and at the check the word bank under the answer
      // leaves, as main's leaves with the bar: the board shortens, and every word above it keeps its
      // place.
      fields = nil
      isLanguage = true
    default:
      return []
    }

    let check = BoardCheck(answer: board.missed)
    let window = try show(
      BoardScreen(step: board.step, check: check, width: width)
        .environment(\.codeRuns, board.refusesRuns ? Self.refusedForTheDay : .unavailable)
        .environment(AppRouter())
        .appDependencies(.hosted())
        .zoonkStyles()
        .dynamicTypeSize(size))
    try await waitForTestCondition("\(board.id) never drew") { check.height > 0 }

    if board.refusesRuns {
      try await activate("Run", in: window)
      try await waitForTestCondition("\(board.id)'s run was never refused") {
        !self.spoken(in: window).contains("Run")
      }
    }

    let before = try await settled(in: window, check: check)

    check.check(isRight: board.checksRight)
    let after = try await settled(in: window, check: check)
    window.isHidden = true

    let onPurpose = fields.flatMap { Self.movesOnPurpose[board.id]?($0) } ?? []
    let named = "\(board.id) at \(size)\(width.map { ", \(Int($0))pt wide" } ?? "")"
    let rows = fields.flatMap { Self.rowsAtCheck[board.id]?($0, board.missed) } ?? []
    var moved: [String] = []
    var grown: [(top: CGFloat, by: CGFloat)] = []
    let line = rows.isEmpty ? 0 : Self.lineHeight(at: size)
    let canWrap = size.isAccessibilitySize || width != nil

    for row in rows {
      guard let was = before.places.first(where: { $0.text.hasPrefix(row.prefix) }),
        let now = after.places.first(where: { $0.text.hasPrefix(row.prefix) })
      else {
        moved.append("\(named): no row reads “\(row.prefix)”")
        continue
      }

      let grew = now.height - was.height
      if grew >= 1, canWrap, let correction = row.correction,
        Self.isCorrectionLine(grew, correction: correction, line: line)
      {
        grown.append((was.top, grew))
      } else if abs(grew) >= 1 {
        moved.append(
          "\(named): “\(row.prefix)” went from \(Int(was.height.rounded()))pt to \(Int(now.height.rounded()))pt"
        )
      }
    }

    let shift = { (top: CGFloat) in grown.filter { $0.top < top }.reduce(0) { $0 + $1.by } }

    for row in rows {
      guard let was = before.places.first(where: { $0.text.hasPrefix(row.prefix) }),
        let now = after.places.first(where: { $0.text.hasPrefix(row.prefix) }),
        abs(now.top - was.top - shift(was.top)) >= 1
      else {
        continue
      }

      moved.append(
        "\(named): “\(row.prefix)” moved \(Int((now.top - was.top).rounded()))pt from \(Int(was.top.rounded()))"
      )
    }

    moved += before.places.compactMap { place -> String? in
      let expected = place.top + shift(place.top)
      let distance = { (now: Place) in abs(now.top - expected) + abs(now.left - place.left) }
      guard !onPurpose.contains(place.text),
        let now = after.places.filter({ $0.text == place.text }).min(by: {
          distance($0) < distance($1)
        })
      else {
        return nil
      }

      let words = "\(named): “\(place.text.prefix(48))”"
      if abs(now.top - expected) >= 1 {
        return
          "\(words) moved \(Int((now.top - place.top).rounded()))pt from \(Int(place.top.rounded()))"
      }

      if abs(now.left - place.left) >= 1 || abs(now.width - place.width) >= 1 {
        return
          "\(words) went from \(Int(place.left.rounded()))pt to \(Int(now.left.rounded()))pt across and from \(Int(place.width.rounded()))pt to \(Int(now.width.rounded()))pt wide"
      }

      return nil
    }

    let grewBy = grown.reduce(0) { $0 + $1.by }
    if abs(after.height - before.height - grewBy) >= 1,
      !Self.growsBelowAtCheck.contains(board.id),
      !(isLanguage && size.isAccessibilitySize)
    {
      moved.append(
        "\(named): the board went from \(Int(before.height.rounded()))pt to \(Int(after.height.rounded()))pt"
      )
    }

    return moved
  }

  /// Waits for the screen to stop moving: a picture loading or a board measuring itself.
  private func settled(in window: UIWindow, check: BoardCheck) async throws -> Reading {
    var last: Reading?
    var reading = read(window, check: check)
    var stillFor = 0

    for _ in 0..<40 where stillFor < 3 {
      try await Task.sleep(for: .milliseconds(120))
      last = reading
      reading = read(window, check: check)
      stillFor = reading == last ? stillFor + 1 : 0
    }

    return reading
  }

  private func read(_ window: UIWindow, check: BoardCheck) -> Reading {
    // A field has no label of its own: VoiceOver names it by what's typed in it.
    let places = accessibilityElements(in: window).compactMap { element -> Place? in
      guard element.isAccessibilityElement,
        let label = [element.accessibilityLabel, element.accessibilityValue]
          .compactMap({ $0 }).first(where: { !$0.isEmpty }),
        element.accessibilityFrame.height > 0
      else {
        return nil
      }

      let frame = element.accessibilityFrame
      return Place(
        text: Self.placed(label), top: frame.minY, height: frame.height, left: frame.minX,
        width: frame.width)
    }

    return Reading(places: places, height: check.height)
  }

  /// A placed word reads as the word once checked, when it no longer offers Remove, so it's
  /// followed by the word: “Position 1: é. Remove.” is “é”, and “Blank 1: ring. Remove.” is
  /// “Blank 1: ring”.
  private static func placed(_ label: String) -> String {
    guard label.hasSuffix(". Remove.") else { return label }
    let word = String(label.dropLast(". Remove.".count))
    return word.replacing(#/^Position \d+: /#, with: "")
  }

  /// The gap a wrong spot puts between its struck name and the right one under it.
  private static let correctionGap: CGFloat = 2

  /// Whether a wrong spot grew by the right name on lines of its own: the gap, then whole lines,
  /// at most one per word of the name.
  private static func isCorrectionLine(_ grew: CGFloat, correction: String, line: CGFloat)
    -> Bool
  {
    let words = max(1, correction.split(separator: " ").count)
    return (1...words).contains { abs(grew - correctionGap - CGFloat($0) * line) < 1 }
  }

  /// One line of a spot's right name, as the board sets it at `size`.
  private static func lineHeight(at size: DynamicTypeSize) -> CGFloat {
    UIHostingController(
      rootView: Text(verbatim: "Ag")
        .typeStyle(.body.weight(.semibold))
        .zoonkStyles()
        .dynamicTypeSize(size)
    )
    .sizeThatFits(
      in: CGSize(width: CGFloat.greatestFiniteMagnitude, height: .greatestFiniteMagnitude)
    )
    .height
  }

  /// A free learner's runs, used up for the day: Subscribe takes Run's place.
  private static let refusedForTheDay = CodeRuns { _ in
    .refused(.limitReached(period: .day, tier: .free))
  }

  private static func texts(_ list: JSONValue?, _ key: String) -> Set<String> {
    guard case .array(let items) = list else { return [] }
    return Set(
      items.compactMap {
        if case .string(let text) = $0[key] { return text }
        return nil
      })
  }

  private static func boards() throws -> [Board] {
    let url = try XCTUnwrap(
      Bundle(for: Self.self).url(forResource: "activity-boards", withExtension: "json"),
      "Run pnpm --filter apple fixtures:boards")
    let data = try Data(contentsOf: url)
    return try JSONDecoder().decode([Board].self, from: data) + refusedRuns(from: data)
  }

  /// The code runner's board in a language our servers run, its runs refused for the day: after a
  /// miss the run bar takes back the refusal's place, and with a right answer standing the
  /// refusal stays.
  private static func refusedRuns(from data: Data) throws -> [Board] {
    let entries = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [[String: Any]])
    var entry = try XCTUnwrap(entries.first { $0["id"] as? String == "activity-codeRunner" })
    var step = try XCTUnwrap(entry["step"] as? [String: Any])
    var content = try XCTUnwrap(step["content"] as? [String: Any])
    var fields = try XCTUnwrap(content["fields"] as? [String: Any])
    fields["language"] = "go"
    content["fields"] = fields
    step["content"] = content
    entry["step"] = step

    return try [("refused", "0", false), ("refusedAfterRight", "5050", true)].map {
      suffix, output, isRight in
      entry["id"] = "activity-codeRunner-\(suffix)"
      entry["missed"] = ["kind": "activity", "answer": ["kind": "output", "output": output]]
      var board = try JSONDecoder().decode(
        Board.self, from: JSONSerialization.data(withJSONObject: entry))
      board.refusesRuns = true
      board.checksRight = isRight
      return board
    }
  }
}

private struct Board: Decodable {
  let id: String
  let step: LessonStep
  let missed: LessonAnswer
  var refusesRuns = false
  var checksRight = false

  private enum CodingKeys: String, CodingKey {
    case id, step, missed
  }
}

private struct Place: Equatable {
  let text: String
  let top: CGFloat
  let height: CGFloat
  let left: CGFloat
  let width: CGFloat
}

/// A row the check may redraw, found by how VoiceOver's label for it starts.
private struct Row {
  let prefix: String
  /// The right name a wrong spot shows beside its struck one; nil on a right spot.
  let correction: String?
}

private struct Reading: Equatable {
  let places: [Place]
  let height: CGFloat
}

@MainActor
@Observable
private final class BoardCheck {
  let answer: LessonAnswer
  var result: LessonStepResult?
  var height: CGFloat = 0

  init(answer: LessonAnswer) {
    self.answer = answer
  }

  func check(isRight: Bool) {
    result = LessonStepResult(
      LocalGrade(isCorrect: isRight, answerText: nil, correctAnswer: nil, feedback: nil))
  }
}

/// The player's one column: the screen, then the learner's turn, as the stage stacks them.
private struct BoardScreen: View {
  let step: LessonStep
  let check: BoardCheck
  /// A narrow phone's width; nil fills the window.
  let width: CGFloat?

  @State private var work = ActivityWork()
  @State private var prompt = LessonPromptAudio()

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        part(.screen)
        part(.turn)
      }
      .padding()
      .onGeometryChange(for: CGFloat.self, of: \.size.height) { check.height = $0 }
    }
    .frame(width: width)
    .environment(work)
    .environment(prompt)
    .environment(\.lessonAudio, Self.silent)
    .environment(\.activityRenderers, .app)
  }

  /// A language board's prompt plays and ends at once, so the sweep never waits on a sound.
  private static let silent = LessonAudio(
    play: { _, _, _, _ in .ended }, speak: { _, _, _, _, _, _ in }, stop: { _ in })

  @ViewBuilder
  private func part(_ part: LessonStepPart) -> some View {
    LessonQuestionStepView(
      step: step,
      context: LessonStepContext(
        lessonId: "board", answer: check.answer, result: check.result,
        isLocked: check.result != nil, waitsForPicture: false, select: { _ in },
        resolveSpoken: { _ in }, check: nil, complete: { _ in }),
      part: part, cantTalk: .constant(false), cantListen: .constant(false))
  }
}
