import Foundation
import ZoonkSchoolsAPI

typealias SharedSubject = SchoolSchemas.SharedSubject
typealias SharedPart = SharedSubject.PartsPayloadPayload
typealias SharedTest = SchoolSchemas.SharedTest

extension MarkScale {
  /// Nil for a scale newer than this build.
  init?(_ scale: SchoolSchemas.MarkScale?) {
    switch scale {
    case .MarkScaleNumber(let scale):
      self = .number(
        .init(
          min: scale.min, max: scale.max, step: scale.step, resultStep: scale.resultStep,
          isLowerBetter: scale.better == .lower,
          bands: (scale.bands ?? []).map { .init(from: $0.from, label: $0.label) }))
    case .MarkScaleLevels(let scale):
      self = .levels(
        scale.levels.map {
          .init(key: $0.key, label: $0.label.additionalProperties, value: $0.value)
        })
    case .MarkScaleComment: self = .comment
    default: return nil
    }
  }

  var isMarked: Bool { self != .comment }
}

extension SharedMarks {
  /// The grade a term was earned in says what its marks are out of, whatever grade they're in now.
  func scale(of subject: SharedSubject, kind: SharedPart.KindPayload = .byHand) -> MarkScale? {
    MarkScale(
      kind == .habit
        ? paper.habitScales.additionalProperties[subject.gradeKey]
        : paper.scales.additionalProperties[subject.gradeKey])
  }

  func name(_ names: [String: String]) -> String {
    SchoolSubject.name(names, in: paper.languages)
  }
}

extension SharedSubject {
  /// Each skill has its level, and nothing is made of them.
  var hasOwnLevels: Bool { value == nil && parts.contains { $0.weight == 0 } }
}

extension SchoolSchemas.PlaceWords {
  /// Nil where only credits count, or this build has no word for it.
  func name(
    of outcome: SchoolSchemas.PaperFacts.StudentsPayloadPayload.OutcomePayload
  ) -> String? {
    switch outcome {
    case .failed: stays
    case .passed: passed
    case .passedByCouncil: passedByCouncil
    case .plan: plan
    case .recovery: recovery
    case .credits, .unrecognized: nil
    }
  }
}
