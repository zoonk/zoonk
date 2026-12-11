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

/// Main's `ExamOptionChecks`: an exam choice's options, each with a square; once `take` that
/// combine are ticked, the others dim until one is unticked. An option taken only in a fixed pick
/// says so under its name.
struct ExamOptionChecks: View {
  let options: [GoalPlan.ExamChoice.Option]
  let take: Int
  @Binding var picked: [String]

  var body: some View {
    let picks = ExamOptionPicks(options: options, take: take, names: picked)

    ForEach(options, id: \.name) { option in
      ChoiceRow(
        Text(verbatim: option.shortName ?? option.name), detail: fixedPickNote(option),
        picks: .several, isPicked: picks.names.contains(option.name),
        canPick: picks.canPick(option.name)
      ) {
        var next = picks
        next.toggle(option.name)
        picked = next.names
      }
    }
  }

  private func fixedPickNote(_ option: GoalPlan.ExamChoice.Option) -> Text? {
    guard let fixed = option.fixedPick else {
      return nil
    }

    let others = fixed.filter { $0 != option.name }.map { name in
      options.first { $0.name == name }.map { $0.shortName ?? $0.name } ?? name
    }

    if others.isEmpty {
      return Text(
        "Taken on its own", tableName: "Plan",
        comment:
          "Under an exam option, such as a double-length module, that candidates take alone, never with any other option of the same choice"
      )
    }

    let names = others.formatted(.list(type: .and))

    return Text(
      "Taken together with \(names)", tableName: "Plan",
      comment:
        "Under an exam option, such as a general module, that candidates take only together with the options named in {options} and with no other"
    )
  }
}
