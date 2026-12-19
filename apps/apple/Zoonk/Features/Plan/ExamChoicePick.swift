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
  static func examChoiceQuestion(group: String, take: Int, unavailable: [String]? = nil) -> Text {
    if unavailable == [group] {
      return Text(
        "Which subject should replace \(group)?", tableName: "Plan",
        comment: "The learner named a subject that could not be matched to the exam.")
    }

    return take > 1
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

  static func examChoiceDescription(take: Int, options: Int) -> Text {
    if takesAnyOption(take: take, options: options) {
      return Text(
        "Your plan includes the ones you pick.", tableName: "Plan",
        comment:
          "Under a question asking which options of an exam the learner will take, when they may take any number of them, such as the elective papers of a national exam. Until they pick, their plan has none of the options."
      )
    }

    return take > 1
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

/// Main's `takesAny`: candidates may take every option, so a pick has no limit worth saying.
func takesAnyOption(take: Int, options: Int) -> Bool {
  take > 1 && take >= options
}

/// Main's `ExamPickLimit`: shown only where a pick has a limit, so callers check `takesAnyOption`.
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
        Text(verbatim: row.fillsAll ? [row.label, fillsAllNote].joinedFacts() : row.label),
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

  private var fillsAllNote: String {
    take == 2
      ? String(
        localized: "Counts as both", table: "Plan",
        comment:
          "Under an exam option, such as a double-length module, that takes both places of a choice whose candidates take two options, so picking it replaces the others"
      )
      : String(
        localized: "Counts as all \(take)", table: "Plan",
        comment:
          "Under an exam option that takes every place of a choice whose candidates take {take} options, so picking it replaces the others. {take} is 3 or more"
      )
  }
}

struct UnavailableChoice: View {
  let group: String
  let names: [String]?

  private func struckThrough(_ list: String) -> AttributedString {
    var value = AttributedString(list)
    value.strikethroughStyle = .single
    return value
  }

  var body: some View {
    if let names, !names.isEmpty, names != [group] {
      let list = names.formatted(.list(type: .and))
      let unavailable = String(localized: "No longer available", table: "SavedLessons")
      Text(struckThrough(list) + AttributedString(" · \(unavailable)"))
        .typeStyle(.note)
        .foregroundStyle(.mutedForeground)
    }
  }
}

struct ExamChoiceAnswers: View {
  let group: String
  let options: [GoalPlan.ExamChoice.Option]
  let take: Int
  let unavailable: [String]?
  @Binding var draft: [String]
  let choose: ([String]) -> Void

  var body: some View {
    UnavailableChoice(group: group, names: unavailable)
    if take > 1 || unavailable?.isEmpty != false {
      SuggestionDescription(Text.examChoiceDescription(take: take, options: options.count))
    }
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
