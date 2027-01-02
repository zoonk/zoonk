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

extension ZoonkSchoolsAPI.Components.Schemas.MarkScale {
  /// What the place asks to pass, as it writes a mark. Nil where nothing is asked or measured.
  var passMark: String? {
    let pass: MarkValue? =
      switch self {
      case .MarkScaleNumber(let numbers): numbers.pass.map(MarkValue.number)
      case .MarkScaleLevels(let levels): levels.pass.map(MarkValue.level)
      case .MarkScaleComment, .MarkScaleUnknown: nil
      }

    return pass.flatMap { MarkScale(self).show($0, locale: .appLanguage) }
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
