import Foundation

extension LessonStep {
  var requestsFeedback: Bool {
    guard case .activity(let content) = self.content else { return false }
    return content.tool?.requestsFeedback == true
  }
}

extension ActivityStepContent {
  var renderer: ActivityRenderer? { ActivityRendererRegistry.app.renderer(for: template) }

  var usesControls: Bool {
    guard practice != nil, case .numeric = check else { return false }
    return renderer?.reading != nil
  }

  func reading(_ answer: ActivityAnswer?) -> Double? {
    renderer?.reading?(self, answer)
  }
}

enum PracticeControls {
  static func formulaModel(_ content: ActivityStepContent, _ answer: ActivityAnswer?) -> Double? {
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
    return model.value(output: output, inputs: values)
  }
  static func unitCircle(_ content: ActivityStepContent, _ answer: ActivityAnswer?) -> Double? {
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
  static func distributionExplorer(_ content: ActivityStepContent, _ answer: ActivityAnswer?)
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

extension LessonPlayerState {
  var practiceAdvance: (title: LocalizedStringResource, answer: ActivityAnswer)? {
    guard practiceView == .exercise, phase == .playing,
      case .activity(let content) = currentStep?.content,
      let title = content.renderer?.advanceTitle
    else { return nil }
    let answer: ActivityAnswer? =
      if case .activity(let current) = currentAnswer { current } else { nil }
    guard let next = content.tool?.advance(answer) else { return nil }
    return (title, next)
  }
}
