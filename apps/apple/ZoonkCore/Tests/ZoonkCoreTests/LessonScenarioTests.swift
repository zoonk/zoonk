import Foundation
import Testing
import ZoonkWire

@testable import ZoonkCore

/// The lessons the web's own reducer tests play (`lesson-player-reducer.test.ts` writes the file),
/// replayed here: after each action, the learner sees here what they see on the web.
struct LessonScenarioTests {
  @Test(arguments: try! LessonScenario.all())
  func playsAsOnTheWeb(_ scenario: LessonScenario) throws {
    var states = [
      LessonPlayerState(
        lessonId: "lesson", steps: scenario.steps, openers: scenario.openers ?? [],
        hasMap: scenario.hasMap, targetLanguage: scenario.targetLanguage)
    ]
    var expected = [scenario.opens]
    #expect(differences(states[0].shown, scenario.opens) == [], "as the lesson opens")

    for (index, move) in scenario.moves.enumerated() {
      var state = states[move.from]
      try state.play(move.action)
      let shown = expected[move.from].merging(move.after) { _, new in new }
      states.append(state)
      expected.append(shown)
      #expect(
        differences(state.shown, shown) == [], "after move \(index + 1), \(move.action.type)")
      if let restarted = move.restarted {
        let here = ((scenario.openers ?? []) + scenario.steps).map(\.id).filter {
          state.rounds[$0, default: 0] != states[move.from].rounds[$0, default: 0]
        }
        #expect(here == restarted, "restarted by move \(index + 1), \(move.action.type)")
      }
    }
  }

  private func differences(_ shown: [String: JSONValue], _ expected: [String: JSONValue])
    -> [String]
  {
    expected.keys.sorted().filter { shown[$0] != expected[$0] }.map {
      "\($0): \(shown[$0]?.text ?? "missing"), on the web \(expected[$0]?.text ?? "missing")"
    }
  }
}

struct LessonScenario: Decodable, Sendable, CustomTestStringConvertible {
  struct Move: Decodable, Sendable {
    let action: Action
    let after: [String: JSONValue]
    let from: Int
    let restarted: [String]?
  }

  struct Action: Decodable, Sendable {
    let type: String
    var answer: LessonAnswer?
    var answers: [RunAnswer]?
    var attemptId: String?
    var counts: Bool?
    var direction: String?
    var held: [RunAnswer]?
    var hyperdrive: Hyperdrive?
    var keepsScreen: Bool?
    var opening: Bool?
    var optionalStepIds: [String]?
    var pictures: [Picture]?
    var place: LessonPlace?
    var result: Result?
    var runId: String?
    var savedMistake: Bool?
    var startedAt: String?
    var stepId: String?
    var stepIds: [String]?
    var steps: [LessonStep]?
    var workedStepIds: Set<String>?
  }

  struct Hyperdrive: Decodable, Sendable {
    let knownStepIds: Set<String>
    let streak: Int
  }

  struct Picture: Decodable, Sendable {
    let image: LessonStepImage
    let stepId: String
  }

  struct Result: Decodable, Sendable {
    let answerText, attemptId, correctAnswer, feedback: String?
    let checked, disputed, isCorrect, savedMistake: Bool
    let score: Double?

    var value: LessonStepResult {
      var result = LessonStepResult(
        isCorrect: isCorrect, answerText: answerText, correctAnswer: correctAnswer,
        feedback: feedback)
      result.attemptId = attemptId
      result.checked = checked
      result.isDisputed = disputed
      result.savedMistake = savedMistake
      result.score = score
      return result
    }
  }

  struct RunAnswer: Decodable, Sendable {
    let answer: LessonAnswer?
    let answeredAt: String
    let isCorrect: Bool
    let result: Result
    let stepId: String

    var value: LessonRunAnswer {
      get throws {
        LessonRunAnswer(
          stepId: stepId, answeredAt: try date(answeredAt), answer: answer, result: result.value,
          isCorrect: isCorrect)
      }
    }
  }

  let title: String
  let hasMap: Bool
  let openers: [LessonStep]?
  let targetLanguage: String?
  let opens: [String: JSONValue]
  let steps: [LessonStep]
  let moves: [Move]

  var testDescription: String { title }

  static func all() throws -> [LessonScenario] {
    let file = repoRootURL()
      .appending(path: "packages/player/src/lesson/lesson-scenarios-native-fixtures.json")
    return try JSONDecoder().decode([LessonScenario].self, from: Data(contentsOf: file))
  }
}

private func date(_ text: String) throws -> Date {
  try Date(text, strategy: Date.ISO8601FormatStyle(includingFractionalSeconds: true))
}

private struct UnknownAction: Error { let type: String }

extension LessonPlayerState {
  fileprivate mutating func play(_ action: LessonScenario.Action) throws {
    switch action.type {
    case "checkConfirmed":
      let id = try #require(action.stepId)
      confirm(
        id, attemptId: try #require(action.attemptId),
        savedMistake: try #require(action.savedMistake as Bool?))
    case "checkFailed": failChecking()
    case "checkResolved":
      resolve(
        try #require(action.stepId), result: try #require(action.result).value,
        counts: try #require(action.counts as Bool?))
    case "checkStarted": _ = startChecking()
    case "completionFailed": completionFailed()
    case "completionRetried": completionSaving()
    case "continue": continueLesson()
    case "explainFirst": explainFirst()
    case "knowThis": knowThis()
    case "navigate": action.direction == "prev" ? goBack() : continueLesson()
    case "runResynced":
      let pictures = Dictionary(
        uniqueKeysWithValues: (action.pictures ?? []).map { ($0.stepId, $0.image) })
      resync(
        answers: try #require(action.answers).map { try $0.value }, place: action.place,
        optionalStepIds: action.optionalStepIds ?? [],
        lesson: pictures.compactMap { id, image in steps[id]?.drawn(image) })
    case "runStarted":
      let hyperdrive = try #require(action.hyperdrive)
      startRun(
        runId: try #require(action.runId),
        answers: try #require(action.answers).map { try $0.value }, place: action.place,
        held: try #require(action.held).map { try $0.value },
        startedAt: try date(try #require(action.startedAt)),
        hyperdrive: .init(knownStepIds: hyperdrive.knownStepIds, streak: hyperdrive.streak),
        optionalStepIds: action.optionalStepIds ?? [],
        keepsScreen: try #require(action.keepsScreen as Bool?),
        workedStepIds: try #require(action.workedStepIds))
    case "selectAnswer": select(action.answer, for: try #require(action.stepId))
    case "skipRestored": restoreSkipped()
    case "skipSpeaking":
      let ids = try #require(action.stepIds)
      skipSpeaking(undoable: true, opening: action.opening ?? false) { ids.contains($0.id) }
    case "skipSteps": skipSteps(try #require(action.stepIds))
    case "skipWriting":
      if let id = action.stepId {
        dontKnow(id)
      } else {
        skipWriting(opening: action.opening ?? false)
      }
    case "stepsRewritten": showWords(of: try #require(action.steps))
    case "takeDisputed":
      let id = try #require(action.stepId)
      dispute(id, attemptId: try #require(results[id]?.attemptId))
    case "tryAgain": tryAgain()
    case "unsentPlaced": resume(from: try #require(action.answers).map { try $0.value })
    default: throw UnknownAction(type: action.type)
    }
  }

  /// What the web writes after each action, in the web's words.
  fileprivate var shown: [String: JSONValue] {
    let step = phase == .completed || phase == .map ? nil : currentStep
    let inView = showingAttemptInView()

    return [
      "answers": .object(answers.mapValues(\.json)),
      "canExplainFirst": .bool(canExplainFirst),
      "canGoBack": .bool(canGoBack),
      "canKnowThis": .bool(canKnowThis),
      "checkFailed": .bool(checkFailed),
      "completion": completion.map {
        .object(["status": .string("\($0.status)"), "testedOut": .bool($0.testedOut)])
      } ?? .null,
      "firstVerdicts": .object(firstVerdicts.mapValues(JSONValue.bool)),
      "helped": .array(lessonOrder.filter(helped.contains).map(JSONValue.string)),
      "hyperdriveStreak": (phase == .feedback ? step.flatMap { hyperdriveStreak(for: $0.id) } : nil)
        .map { .number(Double($0)) } ?? .null,
      "notice": notice.map { .string("\($0)") } ?? .null,
      "phase": .string("\(phase)"),
      "position": step == nil ? .null : .number(Double(position)),
      "queue": .array(queue.map(JSONValue.string)),
      "quickCheck": .bool(quickCheck != nil),
      "results": .object(results.mapValues(\.json)),
      "revealed": .object(revealed.mapValues { .number(Double($0)) }),
      "reviewing": .bool(reviewing),
      "screen": step.map { .string($0.id) } ?? .null,
      "secondTry": .bool(step != nil && isSecondTry),
      "segments": .array(segments.map { .string("\($0)") }),
      "shownAnswer": step == nil ? .null : inView.currentAnswer?.json ?? .null,
      "shownResult": step == nil ? .null : inView.currentResult?.json ?? .null,
      "skippedWritingStepIds": .array(skippedWritingStepIds.map(JSONValue.string)),
      "struggleOffer": struggleOffer.map { .string($0.id) } ?? .null,
      "tryAgain": .bool(missedTry != nil),
      "unavailableStepIds": .array(
        unavailableStepIds.filter { !queue.contains($0) }.map(JSONValue.string)),
    ]
  }
}

extension JSONValue {
  fileprivate var text: String {
    let encoder = JSONEncoder()
    encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
    return (try? encoder.encode(self)).map { String(decoding: $0, as: UTF8.self) } ?? "?"
  }
}

extension LessonAnswer {
  fileprivate var json: JSONValue {
    let written = try! JSONEncoder().encode(self)
    return try! JSONDecoder().decode(JSONValue.self, from: written)
  }
}

extension LessonStepResult {
  fileprivate var json: JSONValue {
    if isDisputed { return .object(["disputed": .bool(true)]) }

    return .object([
      "answerText": answerText.map(JSONValue.string) ?? .null,
      "checked": .bool(checked && !isSampleAnswer),
      "correctAnswer": correctAnswer.map(JSONValue.string) ?? .null,
      "feedback": feedback.map(JSONValue.string) ?? .null,
      "isCorrect": .bool(isCorrect),
      "savedMistake": .bool(savedMistake),
    ])
  }
}

extension LessonStep {
  fileprivate func drawn(_ image: LessonStepImage) -> LessonStep {
    LessonStep(id: id, position: position, skillId: skillId, image: image, content: content)
  }
}
