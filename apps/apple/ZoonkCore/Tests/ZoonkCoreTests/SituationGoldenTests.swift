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

    let choices: [SituationChoice]
    let context: Context
    let expected: Expected
    let name: String
    let situation: String
  }

  private static let folder = repoRootURL()
    .appending(path: "packages/core/src/library/simulations/golden")

  private static let files = [
    "atomicLight": "atomic-light.json", "parcelamento": "parcelamento.json",
  ]

  @Test func everyCaseMatchesCore() throws {
    let corpus = try JSONDecoder().decode(
      Corpus.self, from: Data(contentsOf: Self.folder.appending(path: "traces.json")))

    #expect(corpus.cases.count > 10)

    for item in corpus.cases {
      let file = try #require(Self.files[item.situation])
      let situation = try JSONDecoder().decode(
        Situation.self, from: Data(contentsOf: Self.folder.appending(path: file)))

      let context = SituationEngine.Context(
        facts: item.context.facts,
        rule: item.context.rule.map {
          SituationEngine.Rule(
            action: $0.action, slot: $0.slot, trigger: $0.trigger, value: $0.value)
        },
        starts: item.context.starts)

      let result = SituationEngine.run(situation, item.choices, context: context)
      #expect(expected(of: result) == item.expected, "\(item.name)")
    }
  }

  private func expected(of result: SituationEngine.Result) -> Case.Expected {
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
        outcome: outcome.id, outcomeTurn: outcomeTurn, pending: pending(state.pending),
        trace: state.trace.map {
          Case.Expected.Turn(pending: pending($0.pending), turn: $0.turn, values: $0.values)
        },
        values: state.values)
    }
  }
}
