import Foundation

extension LessonStep {
  /// Core's `isSituationStep`: an acting screen inside a lesson's situation. Its move shows what it
  /// causes and never counts: no verdict, retry or mistake, and nothing is sent.
  public var situation: SituationLink? {
    switch content {
    case .hook(let hook): hook.situation
    case .activity(let activity): activity.situation
    default: nil
    }
  }

  public var isSituation: Bool {
    situation != nil
  }

  /// The learner's own rule in a situation: never graded, it shows what the sentence gives as it's
  /// built.
  public var isSituationRule: Bool {
    if case .activity(let activity) = content {
      return activity.template == "slots" && activity.situation != nil
    }

    return false
  }

  /// A rule whose every part comes prefilled is a sentence already, which the learner can keep.
  public var prefilledRule: LessonAnswer? {
    guard isSituationRule, case .activity(let activity) = content,
      let fields = try? activity.fields(as: SlotsFields.self)
    else {
      return nil
    }

    let ids = fields.slots.compactMap(\.initial)
    return ids.count == fields.slots.count ? .activity(.selection(ids)) : nil
  }

  /// The options a decision picks from, by id and words.
  fileprivate var choiceOptions: [(id: String, text: String)] {
    switch content {
    case .hook(let hook) where hook.variant == .guess:
      (hook.options ?? []).map { ($0.id, $0.text) }
    case .activity(let activity):
      if case .choice(_, let options, _, _) = activity.check {
        options.map { ($0.id, $0.text) }
      } else {
        []
      }
    default:
      []
    }
  }
}

extension LessonAnswer {
  fileprivate var pickedOptionId: String? {
    switch self {
    case .hookGuess(let optionId): optionId
    case .activity(let answer): answer.optionId
    default: nil
    }
  }
}

extension LessonPlayerEngine {
  /// On a way back, the option the learner picked at the decision it reopens, matched by its words
  /// since the way back has options of its own.
  public func lastMoveId(_ step: LessonStep) -> String? {
    guard let replays = step.situation?.replays,
      let decision = steps.values.first(where: { $0.position == replays }),
      let pickedId = answers[decision.id]?.pickedOptionId,
      let picked = decision.choiceOptions.first(where: { $0.id == pickedId })
    else {
      return nil
    }

    return step.choiceOptions.first { $0.text == picked.text }?.id
  }
}

extension LessonPlace {
  /// Main's `getReplayPlace`: every situation screen of a lesson carries the same situation, so a
  /// world's kept decision from any of them is replayed on the lesson's run screen, with the
  /// screens before it one tap back.
  public static func replay(_ stepId: String?, in steps: [LessonStep]) -> LessonPlace? {
    let isKept = steps.contains { step in
      guard step.id == stepId, case .simulation = step.content else { return false }
      return true
    }

    let run = steps.first { step in
      guard case .simulation(let content) = step.content else { return false }
      return content.screen == .run
    }

    guard isKept, let run else { return nil }
    return LessonPlace(atMap: false, stepId: run.id)
  }
}
