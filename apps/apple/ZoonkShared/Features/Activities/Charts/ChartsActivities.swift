import SwiftUI

extension FormulaModelFields {
  var entry: Variable? { variables.first { $0.control == .answer } }
}

enum ChartsActivities {
  static let renderers: [ActivityRenderer] = [
    ActivityRenderer(template: "chartReader") { context, fields in
      ChartReaderCanvas(context: context, fields: fields)
    },
    ActivityRenderer(
      template: "formulaModel", reading: formulaModel,
      numericQuestionAsTitle: { $0.entry != nil }, readingText: modelReadingText,
      canvas: { context, fields in
        FormulaModelCanvas(context: context, fields: fields)
      }),
    ActivityRenderer(
      template: "patternTable",
      expected: { .assignment($0.expected) },
      grade: { content, answer in
        (try? content.fields(as: PatternTableFields.self))?.grade(answer) ?? false
      },
      canvas: { context, fields in
        PatternTableCanvas(context: context, fields: fields)
      }
    ),
    ActivityRenderer(
      template: "patternTester",
      explain: { (checked: ActivityChecked, fields: PatternTesterFields) in
        checked.isCorrect ? nil : AnyView(PatternTesterExplain(fields: fields))
      },
      canvas: { context, fields in
        PatternTesterCanvas(context: context, fields: fields)
      }
    ),
  ]
}

extension ChartsActivities {
  fileprivate static func modelReadingText(
    _ content: ActivityStepContent, _ answer: ActivityAnswer, _ value: Double
  ) -> (answer: String?, correct: String?)? {
    guard case .numeric(_, let expected, _, _, _, let inputs, let output) = content.check,
      let fields = try? content.fields(as: FormulaModelFields.self)
    else { return nil }
    if let entry = fields.entry, let typed = answer.positions?[entry.name],
      let target = inputs?.first(where: { $0.name == entry.name })?.value
    {
      return (
        ActivityNumberFormat.format(typed, unit: entry.unit),
        typed == target ? nil : ActivityNumberFormat.format(target, unit: entry.unit)
      )
    }
    guard let states = (fields.outputs.first { $0.id == output } ?? fields.outputs.first)?.states
    else { return nil }
    return (states.first { $0.value == value }?.label, states.first { $0.value == expected }?.label)
  }

  fileprivate static func formulaModel(_ content: ActivityStepContent, _ answer: ActivityAnswer?)
    -> Double?
  {
    let positions = answer?.positions
    if answer != nil && positions == nil { return nil }
    guard case .numeric(_, _, _, _, _, _, let output) = content.check else { return nil }
    guard let model = try? content.fields(as: FormulaModelFields.self) else { return nil }
    let start = model.startingValues.merging(model.eventsOff) { $1 }
    let values = positions ?? start
    guard values.keys == start.keys,
      model.variables.allSatisfy({ variable in
        guard let value = values[variable.name] else { return false }
        return ChartsMath.isMultiple(value - variable.min, of: variable.step)
      }), model.eventsOff.keys.allSatisfy({ values[$0] == 0 || values[$0] == 1 })
    else { return nil }
    if let entry = model.entry { return positions?[entry.name] }
    return model.value(output: output, inputs: values)
  }
}
