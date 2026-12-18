import SwiftUI

extension ActivityRenderer {
  static let ruleBoard = ActivityRenderer(template: "ruleBoard") { context, fields in
    RuleBoardCanvas(fields: fields, context: context)
  }
}

/// Main's `RuleBoardActivity`: change one fact at a time and see whether a sentence of the lesson
/// applies, with its source and limit. Never a verdict.
private struct RuleBoardCanvas: View {
  let fields: RuleBoardFields
  let context: ActivityCanvasContext

  @ActivityState private var values: [String: Int]

  init(fields: RuleBoardFields, context: ActivityCanvasContext) {
    self.fields = fields
    self.context = context
    _values = ActivityState(wrappedValue: fields.startingValues, "values")
  }

  private var isChecked: Bool {
    if case .checked = context.phase { true } else { false }
  }

  var body: some View {
    let match = fields.matchingRules(values).first
    let shown = match.map { [$0] } ?? fields.rules

    VStack(alignment: .leading, spacing: 16) {
      ForEach(fields.facts) { fact in
        VStack(alignment: .leading, spacing: 6) {
          Text(verbatim: fact.label)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)

          FlowLayout {
            ForEach(Array(fact.options.enumerated()), id: \.offset) { index, option in
              let isPicked = values[fact.id] == index

              Button {
                values[fact.id] = index
              } label: {
                Text(verbatim: option)
              }
              .buttonStyle(
                ActivityTileStyle(mark: isPicked ? .selected : .plain, isGridChoice: true)
              )
              .disabled(isChecked)
              .accessibilityAddTraits(isPicked ? .isSelected : [])
            }
          }
          .accessibilityElement(children: .contain)
          .accessibilityLabel(Text(verbatim: fact.label))
        }
      }

      VStack(alignment: .leading, spacing: 16) {
        ForEach(shown, id: \.name) { rule in
          VStack(alignment: .leading, spacing: 8) {
            Group {
              if match != nil {
                Text("\(rule.name) applies", tableName: "Activities")
              } else {
                Text("\(rule.name) doesn’t apply", tableName: "Activities")
              }
            }
            .typeStyle(.body.weight(.semibold))

            LessonRichText(rule.basis)
              .padding(.leading, 12)
              .overlay(alignment: .leading) { Rectangle().fill(.border).frame(width: 2) }

            Text(verbatim: [rule.source, rule.limit].joined(separator: " · "))
              .typeStyle(.note)
              .foregroundStyle(.mutedForeground)
          }
          .accessibilityElement(children: .combine)
        }
      }
      .announcesStatus(
        match.map { String(localized: "\($0.name) applies", table: "Activities") }
          ?? fields.rules.map { String(localized: "\($0.name) doesn’t apply", table: "Activities") }
          .joined(separator: " "))
    }
  }
}
