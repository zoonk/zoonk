import Foundation

extension ActivityStepContent {
  var usesControls: Bool {
    guard practice != nil else { return false }
    if template == "sheet" { return true }
    guard case .numeric = check else { return false }
    return ["formulaModel", "distributionExplorer", "unitCircle"].contains(template)
  }

  func reading(_ answer: ActivityAnswer?) -> Double? {
    let positions = answer?.positions
    if answer != nil && positions == nil { return nil }
    if template == "sheet", let sheet = try? fields(as: SheetFields.self), let positions,
      sheet.remainder(positions) == 0
    {
      return positions.values.first
    }
    guard case .numeric(_, _, _, _, _, _, let output) = check else { return nil }
    switch template {
    case "formulaModel":
      guard let model = try? fields(as: FormulaModelFields.self) else { return nil }
      let start = model.startingValues.merging(model.eventsOff) { $1 }
      let values = positions ?? start
      guard values.keys == start.keys,
        model.variables.allSatisfy({ variable in
          guard let value = values[variable.name] else { return false }
          return ChartsMath.isMultiple(value - variable.min, of: variable.step)
        }), model.eventsOff.keys.allSatisfy({ values[$0] == 0 || values[$0] == 1 })
      else { return nil }
      return model.value(output: output, inputs: values)
    case "unitCircle":
      guard let circle = try? fields(as: UnitCircleFields.self),
        let trig = circle.show.first(where: { $0.rawValue == output }) ?? circle.show.first,
        let angle = positions?["angle"] ?? (answer == nil ? circle.startAngle : nil)
      else { return nil }
      if let positions {
        guard positions.count == 1, case .numeric(_, _, _, _, _, let inputs, _) = check else {
          return nil
        }
        let target = inputs?.first { $0.name == "angle" }?.value ?? circle.startAngle
        let step = UnitCircleAngle.step([circle.degrees(circle.startAngle), circle.degrees(target)])
        let degrees = circle.degrees(angle)
        guard abs(UnitCircleAngle.snap(degrees, step: step) - degrees) < 0.001 else { return nil }
      }
      return circle.value(trig, degrees: circle.degrees(angle))
    case "distributionExplorer":
      guard let distribution = try? fields(as: DistributionExplorerFields.self) else { return nil }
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
    default: return nil
    }
  }
}
