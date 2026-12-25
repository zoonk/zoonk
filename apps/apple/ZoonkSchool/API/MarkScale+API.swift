import ZoonkSchoolsAPI

extension MarkScale {
  init(_ scale: ZoonkSchoolsAPI.Components.Schemas.MarkScale) {
    switch scale {
    case .MarkScaleNumber(let numbers):
      self = .number(
        Numbers(
          min: numbers.min, max: numbers.max, step: numbers.step, resultStep: numbers.resultStep,
          isLowerBetter: numbers.better == .lower,
          bands: (numbers.bands ?? []).map { .init(from: $0.from, label: $0.label) }))
    case .MarkScaleLevels(let levels):
      self = .levels(
        levels.levels.map {
          Level(key: $0.key, label: $0.label.additionalProperties, value: $0.value)
        })
    case .MarkScaleComment, .MarkScaleUnknown: self = .comment
    }
  }
}

extension MarkValue {
  init?(_ value: ZoonkSchoolsAPI.Components.Schemas.MarkCell.ValuePayload) {
    if let number = value.value1 {
      self = .number(number)
    } else if let level = value.value2 {
      self = .level(level)
    } else {
      return nil
    }
  }
}
