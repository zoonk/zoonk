import Foundation
import Testing
import ZoonkWire

@testable import ZoonkCore

/// Core writes `golden/traces.json` from its reducer; every platform's reducer must match it, or a
/// learner's run would end differently on the phone than the server grades it.
struct SituationGoldenTests {
  private struct Corpus: Decodable {
    let cases: [Case]
  }

  private struct Case: Decodable {
    struct Context: Decodable {
      struct Rule: Decodable {
        let action: String
        let slot: String
        let trigger: String
        let value: Double
      }

      let facts: [String: SituationFactValue]?
      let pending: [Expected.Pending]?
      let rule: Rule?
      let starts: [String: Double]?
    }

    struct Expected: Decodable, Equatable {
      struct Change: Decodable, Equatable {
        let from: Double
        let quantity: String
        let to: Double
        let turn: Int
      }

      struct Pending: Decodable, Equatable {
        let amount: Double
        let count: Double
        let record: String
        let remaining: Double
      }

      struct Turn: Decodable, Equatable {
        let pending: [Pending]
        let turn: Int
        let values: [String: Double]
      }

      let status: String
      let beat: String?
      let changes: [Change]?
      let outcome: String?
      let outcomeTurn: Int?
      let pending: [Pending]?
      let trace: [Turn]?
      let values: [String: Double]?
    }

    let `case`: String?
    let choices: [SituationChoice]
    let context: Context
    let expected: Expected
    let name: String
    let situation: String?
  }

  private static let folder = repoRootURL()
    .appending(path: "packages/core/src/library/simulations/golden")

  private static let files = [
    "atomicLight": "atomic-light.json", "casaAbril": "casa-abril.json",
    "parcelamento": "parcelamento.json",
  ]

  private static let cases = ["abTest": "chapter-case.json"]

  private func load<T: Decodable>(_ type: T.Type, _ file: String) throws -> T {
    try JSONDecoder().decode(type, from: Data(contentsOf: Self.folder.appending(path: file)))
  }

  @Test func everyCaseMatchesCore() throws {
    let corpus = try JSONDecoder().decode(
      Corpus.self, from: Data(contentsOf: Self.folder.appending(path: "traces.json")))

    #expect(corpus.cases.count > 20)

    for item in corpus.cases {
      let scene: SituationEngine.Scene

      if let name = item.case {
        scene = try load(ChapterCase.self, try #require(Self.cases[name])).scene
      } else {
        scene = SituationEngine.Scene(
          try load(Situation.self, try #require(Self.files[item.situation ?? ""])))
      }

      let context = SituationEngine.Context(
        facts: item.context.facts,
        pending: item.context.pending?.map {
          SituationEngine.Pending(
            amount: $0.amount, count: $0.count, record: $0.record, remaining: $0.remaining)
        },
        rule: item.context.rule.map {
          SituationEngine.Rule(
            action: $0.action, slot: $0.slot, trigger: $0.trigger, value: $0.value)
        },
        starts: item.context.starts)

      let result = SituationEngine.run(scene, item.choices, context: context)
      #expect(expected(of: result) == item.expected, "\(item.name)")
    }
  }

  /// The second lesson of a world starts from what the first left running, and only from a state the
  /// validator proved: a record off its steps or past its turns falls back to nothing running.
  @Test func aLessonStartsFromWhatTheWorldCarries() throws {
    let situation = try load(Situation.self, "casa-abril.json")
    let machine = { (remaining: Double, amount: Double) in
      SituationEngine.Pending(amount: amount, count: 6, record: "parcela", remaining: remaining)
    }
    let world = { (pending: [SituationEngine.Pending]) in
      SituationEngine.carriedContext(
        situation,
        world: .init(pending: pending, values: ["reserve": 1000, "month": 5000]))
    }

    #expect(SituationEngine.carriedContext(situation, world: nil) == .init())
    #expect(
      world([machine(3, -8000)]) == .init(pending: [machine(3, -8000)], starts: ["reserve": 1000]))
    #expect(world([machine(4, -8000)]).pending == [])
    #expect(world([machine(3, -7500)]).pending == [])
    #expect(world([]).pending == [])
  }

  private func expected(of result: SituationEngine.SceneResult) -> Case.Expected {
    let pending = { (items: [SituationEngine.Pending]) in
      items.map {
        Case.Expected.Pending(
          amount: $0.amount, count: $0.count, record: $0.record, remaining: $0.remaining)
      }
    }

    switch result {
    case .invalid:
      return Case.Expected(
        status: "invalid", beat: nil, changes: nil, outcome: nil, outcomeTurn: nil, pending: nil,
        trace: nil, values: nil)
    case .awaiting(let beat, _):
      return Case.Expected(
        status: "awaiting", beat: beat.id, changes: nil, outcome: nil, outcomeTurn: nil,
        pending: nil, trace: nil, values: nil)
    case .ended(let outcome, let outcomeTurn, let state):
      return Case.Expected(
        status: "ended", beat: nil,
        changes: state.changes.map {
          Case.Expected.Change(from: $0.from, quantity: $0.quantity, to: $0.to, turn: $0.turn)
        },
        outcome: outcome, outcomeTurn: outcomeTurn, pending: pending(state.pending),
        trace: state.trace.map {
          Case.Expected.Turn(pending: pending($0.pending), turn: $0.turn, values: $0.values)
        },
        values: state.values)
    }
  }
}
