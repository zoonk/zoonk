import SwiftUI

enum ChartsActivities {
  static let renderers: [ActivityRenderer] = [
    ActivityRenderer(template: "chartReader") { context, fields in
      ChartReaderCanvas(context: context, fields: fields)
    },
    ActivityRenderer(
      template: "distributionExplorer", reading: PracticeControls.distributionExplorer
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
      template: "formulaModel", preview: { _ in true }, reading: PracticeControls.formulaModel,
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
      template: "unitCircle", badge: .always(.turnIt), reading: PracticeControls.unitCircle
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
