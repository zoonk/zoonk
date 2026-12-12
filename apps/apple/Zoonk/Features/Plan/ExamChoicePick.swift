import SwiftUI

extension GoalPlan.ExamChoice {
  var pickedNames: String? {
    let names = options.filter { subjects.contains($0.name) }.map { $0.shortName ?? $0.name }
    return names.isEmpty ? nil : names.formatted(.list(type: .and))
  }

  /// Main's `PlanChoiceLines`: "Foreign language: Spanish".
  var followingLine: String? {
    pickedNames.map { names in
      String(
        localized: "\(group): \(names)", table: "Plan",
        comment:
          "An exam's choice, such as its foreign language, then the options the learner's plan studies, listed as the exam's notice names them"
      )
    }
  }
}

/// Main's `toggleExamOption` for a choice whose candidates take several options: up to `take`
/// that combine, or one fixed pick whole, which a tap swaps for the rest; kept in the notice's
/// order.
struct ExamOptionPicks: Equatable {
  let options: [GoalPlan.ExamChoice.Option]
  let take: Int
  private(set) var names: [String]

  init(options: [GoalPlan.ExamChoice.Option], take: Int, names: [String]) {
    self.options = options
    self.take = take
    self.names = options.map(\.name).filter(names.contains)
  }

  private func fixedPick(of name: String) -> [String]? {
    options.first { $0.name == name }?.fixedPick
  }

  private var combined: [String] {
    names.filter { fixedPick(of: $0) == nil }
  }

  func canPick(_ name: String) -> Bool {
    fixedPick(of: name) != nil || combined.contains(name) || combined.count < take
  }

  mutating func toggle(_ name: String) {
    if let fixed = fixedPick(of: name) {
      names = fixed.allSatisfy(names.contains) ? [] : fixed
      return
    }

    let others = combined

    guard others.contains(name) || others.count < take else {
      return
    }

    names = options.map(\.name).filter {
      $0 == name ? !others.contains(name) : others.contains($0)
    }
  }

  func canSave(over saved: [String]) -> Bool {
    !names.isEmpty && names != options.map(\.name).filter(saved.contains)
  }
}

extension Text {
  static func examChoiceQuestion(group: String, take: Int) -> Text {
    take > 1
      ? Text(
        "\(group): which ones will you take?", tableName: "Plan",
        comment:
          "Asks which options of an exam's choice, like the modules a course takes, the learner takes; they take several"
      )
      : Text(
        "\(group): which one will you take?", tableName: "Plan",
        comment:
          "Asks which option of an exam's choice, like its foreign language, the learner takes")
  }

  static func examChoiceDescription(take: Int) -> Text {
    take > 1
      ? Text(
        "Pick up to \(take) so your plan includes them.", tableName: "Plan",
        comment:
          "Under a question asking which options of an exam the learner will take, such as two of its subject modules. Until they pick, their plan has none of the options. {take} is how many they can pick, always 2 or more."
      )
      : Text(
        "Pick one so your plan includes it.", tableName: "Plan",
        comment:
          "Under a question asking which option of an exam the learner will take, such as its foreign language. Until they pick, their plan has none of the options."
      )
  }
}

struct ExamPickLimit: View {
  let take: Int

  var body: some View {
    Text(
      "Pick up to \(take).", tableName: "Plan",
      comment:
        "Over the options of an exam's choice whose candidates take several of them, like two of a course's modules"
    )
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
  }
}

/// Main's `ExamOptionChecks`: one row per pick a tap makes, each with a square; once `take` that
/// combine are ticked, the others dim until one is unticked. Options taken only together share a
/// row ("A + B"), and an option that fills every place alone says so.
struct ExamOptionChecks: View {
  let options: [GoalPlan.ExamChoice.Option]
  let take: Int
  @Binding var picked: [String]

  private struct Row: Identifiable {
    let id: String
    let label: String
    let fillsAll: Bool
  }

  private var rows: [Row] {
    options.compactMap { option in
      guard let pick = option.fixedPick, pick.count > 1 else {
        return Row(id: option.name, label: label(option.name), fillsAll: option.fixedPick != nil)
      }

      guard pick.first == option.name else {
        return nil
      }

      return Row(id: option.name, label: pick.map(label).joined(separator: " + "), fillsAll: false)
    }
  }

  var body: some View {
    let picks = ExamOptionPicks(options: options, take: take, names: picked)

    ForEach(rows) { row in
      ChoiceRow(
        Text(verbatim: row.label), detail: row.fillsAll ? fillsAllNote : nil,
        picks: .several, isPicked: picks.names.contains(row.id), canPick: picks.canPick(row.id)
      ) {
        var next = picks
        next.toggle(row.id)
        picked = next.names
      }
    }
  }

  private func label(_ name: String) -> String {
    options.first { $0.name == name }.map { $0.shortName ?? $0.name } ?? name
  }

  private var fillsAllNote: Text {
    take == 2
      ? Text(
        "Counts as both", tableName: "Plan",
        comment:
          "Under an exam option, such as a double-length module, that takes both places of a choice whose candidates take two options, so picking it replaces the others"
      )
      : Text(
        "Counts as all \(take)", tableName: "Plan",
        comment:
          "Under an exam option that takes every place of a choice whose candidates take {take} options, so picking it replaces the others. {take} is 3 or more"
      )
  }
}

struct UnavailableChoice: View {
  let names: [String]?

  var body: some View {
    if let names, !names.isEmpty {
      let list = names.formatted(.list(type: .and))
      let unavailable = String(localized: "No longer available", table: "SavedLessons")
      Text(verbatim: "\(list) · \(unavailable)")
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }
}

struct ExamChoiceAnswers: View {
  let options: [GoalPlan.ExamChoice.Option]
  let take: Int
  let unavailable: [String]?
  @Binding var draft: [String]
  let choose: ([String]) -> Void

  var body: some View {
    UnavailableChoice(names: unavailable)
    if take > 1 {
      DividedRows {
        ExamOptionChecks(options: options, take: take, picked: $draft)
      }
    } else {
      VStack(spacing: 8) {
        ForEach(options, id: \.self) { option in
          Button(option.shortName ?? option.name) { choose([option.name]) }
            .buttonStyle(.outline)
            .buttonSizing(.flexible)
        }
      }
    }
  }
}
