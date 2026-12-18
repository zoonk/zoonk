import SwiftUI

extension LessonForm {
  /// Main's `useFormLabels`: what a flip shows instead.
  var flipLabel: LocalizedStringResource {
    switch self {
    case .chart: LocalizedStringResource("Chart", table: "Player")
    case .code: LocalizedStringResource("Code", table: "Player")
    case .diagram: LocalizedStringResource("Diagram", table: "Player")
    case .explorable:
      LocalizedStringResource(
        "Explore", table: "Player", comment: "Flips a lesson screen to a model the learner moves")
    case .scene:
      LocalizedStringResource(
        "Scene", table: "Player", comment: "Flips a lesson screen to a scene told in words")
    case .table: LocalizedStringResource("Table", table: "Player")
    case .timeline: LocalizedStringResource("Timeline", table: "Player")
    case .workedSteps:
      LocalizedStringResource(
        "Steps", table: "Player", comment: "Flips a lesson screen to its idea worked in steps")
    case .unrecognized: LocalizedStringResource("Table", table: "Player")
    }
  }
}

/// Main's `LessonForms` flips: the screen's other forms, each one tap away. A form still to be
/// prepared shows busy while the visible one stays.
struct LessonFormFlips: View {
  let stepId: String
  let forms: LessonForms
  let applied: AppliedFigure?

  var body: some View {
    let selected = forms.selected(stepId, applied: applied)
    let entries = forms.entries(stepId, applied: applied)
    let options = entries.filter { $0.key != selected }
    let preparing = forms.preparing[stepId]

    if !options.isEmpty {
      FlowLayout(spacing: 8, rowAlignment: .trailing, rowSpacing: 4) {
        ForEach(options, id: \.key) { entry in
          BusyButton(isBusy: preparing == entry.key, icon: .swap) {
            forms.flip(stepId, to: entry, applied: applied)
          } label: {
            Text(entry.shown.flipLabel)
          }
          .buttonStyle(.ghost)
          .controlSize(.small)
          .disabled(preparing != nil && preparing != entry.key)
        }
      }
      .frame(maxWidth: .infinity, alignment: .trailing)
      .announcesStatus(
        entries.first { $0.key == selected }.map { String(localized: $0.shown.flipLabel) })
    }
  }
}

/// A screen in one of its forms: an explored activity, a table, worked steps or a scene.
struct LessonFormDrawing: View {
  let content: LessonFormContent

  var body: some View {
    switch content {
    case .drawing(_, let explore):
      ExploredActivityView(explore: explore)
    case .table(let table):
      LessonTextBlocks(Self.markdown(table))
    case .steps(let steps):
      LessonTextBlocks(
        steps.enumerated().map { "\($0.offset + 1). \($0.element)" }.joined(separator: "\n")
      )
      .typeStyle(.lessonText)
    case .scene(let scene):
      LessonTextBlocks(scene)
        .typeStyle(.lessonText)
    }
  }

  /// A pipe table, which lessons' rich text already draws.
  static func markdown(_ table: LessonFormContent.Table) -> String {
    let row = { (cells: [String]) in
      "| "
        + cells.map { $0.replacing("|", with: "\\|").replacing("\n", with: " ") }
        .joined(separator: " | ") + " |"
    }

    return ([row(table.headings), row(table.headings.map { _ in "---" })] + table.rows.map(row))
      .joined(separator: "\n")
  }
}

/// The world example: the same idea told in the learner's world, beside the lesson's own.
struct LessonWorldLine: View {
  let text: String

  var body: some View {
    LessonRichText(text)
      .typeStyle(.lessonText)
      .padding(.leading, 16)
      .overlay(alignment: .leading) {
        Rectangle().fill(.border).frame(width: 2)
      }
  }
}
