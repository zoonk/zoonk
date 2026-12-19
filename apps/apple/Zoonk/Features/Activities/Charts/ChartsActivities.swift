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
      template: "distributionExplorer", reading: distributionExplorer
    ) { context, fields in
      DistributionExplorerCanvas(context: context, fields: fields)
    },
    ActivityRenderer(
      template: "randomSimulation",
      badge: .by { content in
        if case .chance = try? content.fields(as: RandomSimulationFields.self) {
          return .predictFirst
        }
        return nil
      },
      // Chance mode asks for a guess first, then runs.
      showsCheckFirst: { content in
        if case .chance = try? content.fields(as: RandomSimulationFields.self) { return true }
        return false
      },
      explain: { (_: ActivityChecked, fields: RandomSimulationFields) in
        guard case .sampling(let sampling) = fields else {
          return nil
        }

        return AnyView(SamplingExplain(fields: sampling))
      },
      canvas: { context, fields in
        RandomSimulationCanvas(context: context, fields: fields)
      }
    ),
    ActivityRenderer(template: "numberLine") { context, fields in
      NumberLineCanvas(context: context, fields: fields)
    },
    ActivityRenderer(
      template: "lineCrossing", badge: .always(.moveLine),
      grade: { content, answer in
        (try? content.fields(as: LineCrossingFields.self)).map {
          LineCrossingModel.grade($0, answer)
        } ?? false
      },
      explain: { (checked: ActivityChecked, fields: LineCrossingFields) in
        checked.isCorrect
          ? nil : AnyView(LineCrossingExplain(fields: fields, checked: checked))
      },
      canvas: { context, fields in
        LineCrossingCanvas(context: context, fields: fields)
      }
    ),
    ActivityRenderer(
      template: "formulaModel", preview: { _ in true }, reading: formulaModel,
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
    ActivityRenderer(template: "areaModel") { context, fields in
      AreaModelCanvas(context: context, fields: fields)
    },
    ActivityRenderer(
      template: "balance",
      explain: { (_: ActivityChecked, fields: BalanceFields) in
        AnyView(BalanceExplain(fields: fields))
      },
      canvas: { context, fields in
        BalanceCanvas(context: context, fields: fields)
      }
    ),
    ActivityRenderer(
      template: "unitCircle", badge: .always(.turnIt), reading: unitCircle
    ) { context, fields in
      UnitCircleCanvas(context: context, fields: fields)
    },
    ActivityRenderer(
      template: "geometryBoard", badge: .always(.dragCorner),
      explain: { (_: ActivityChecked, fields: GeometryBoardFields) in
        AnyView(
          LessonRichText(fields.invariant)
            .typeStyle(.body)
            .frame(maxWidth: .infinity, alignment: .leading))
      },
      canvas: { context, fields in
        GeometryBoardCanvas(context: context, fields: fields)
      }
    ),
    ActivityRenderer(
      template: "moleculeBuilder",
      grade: { content, answer in
        guard let fields = try? content.fields(as: MoleculeBuilderFields.self),
          let target = MoleculeModel.parse(fields.formula),
          let build = try? answer.decode(as: MoleculeBuild.self), build.kind == "molecule"
        else {
          return false
        }

        return MoleculeModel.isComplete(build, target)
      },
      // The board keeps the learner's own build, so one complete build is drawn here.
      explain: { (checked: ActivityChecked, fields: MoleculeBuilderFields) in
        if case .interaction = checked.content.check, checked.isCorrect {
          return nil
        }

        return AnyView(
          MoleculeExample(
            fields: fields,
            title: Text(
              "One correct build", tableName: "ActivitiesCharts")))
      },
      canvas: { context, fields in
        MoleculeBuilderCanvas(context: context, fields: fields)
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
  fileprivate static func unitCircle(_ content: ActivityStepContent, _ answer: ActivityAnswer?)
    -> Double?
  {
    let positions = answer?.positions
    if answer != nil && positions == nil { return nil }
    guard case .numeric(_, _, _, _, _, _, let output) = content.check else { return nil }
    guard let circle = try? content.fields(as: UnitCircleFields.self),
      let trig = circle.show.first(where: { $0.rawValue == output }) ?? circle.show.first,
      let angle = positions?["angle"] ?? (answer == nil ? circle.startAngle : nil)
    else { return nil }
    if let positions {
      guard positions.count == 1, case .numeric(_, _, _, _, _, let inputs, _) = content.check else {
        return nil
      }
      let target = inputs?.first { $0.name == "angle" }?.value ?? circle.startAngle
      let step = UnitCircleAngle.step([circle.degrees(circle.startAngle), circle.degrees(target)])
      let degrees = circle.degrees(angle)
      guard abs(UnitCircleAngle.snap(degrees, step: step) - degrees) < 0.001 else { return nil }
    }
    return circle.value(trig, degrees: circle.degrees(angle))
  }
  fileprivate static func distributionExplorer(
    _ content: ActivityStepContent, _ answer: ActivityAnswer?
  )
    -> Double?
  {
    let positions = answer?.positions
    if answer != nil && positions == nil { return nil }
    guard case .numeric(_, _, _, _, _, _, _) = content.check else { return nil }
    guard let distribution = try? content.fields(as: DistributionExplorerFields.self) else {
      return nil
    }
    if answer == nil {
      return DistributionModel.percent(distribution.distribution, distribution.handles)
    }
    guard positions?.count == 2, let from = positions?["from"], let to = positions?["to"],
      from < to
    else { return nil }
    let range = DistributionModel.domain(distribution)
    let step = DistributionModel.step(distribution, domain: range)
    let domain = DistributionModel.snapped(range, step: step)
    guard domain.contains(from), domain.contains(to), ChartsMath.isMultiple(from, of: step),
      ChartsMath.isMultiple(to, of: step)
    else { return nil }
    return DistributionModel.percent(distribution.distribution, .init(from: from, to: to))
  }
}
