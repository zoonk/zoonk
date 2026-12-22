import SwiftUI

@testable import Zoonk

/// What a screen draws for a value that reaches it as one the app doesn't know. Every other field
/// in `unknown-values.json` is left out before a screen gets it, which the sweep sees by itself.
@MainActor
enum UnknownValueScreens {
  /// Whether the part of `answer` that holds the new value of `field` is drawn without saying
  /// anything about it. Nil for a field with nothing to check here.
  static func leavesOut(_ field: String, in answer: UnknownValueTests.Answer) -> Bool? {
    field.hasSuffix(".baseMapId") ? asksForNewMap(answer.got) : checks[field]?(answer.got)
  }

  static var fields: Set<String> { Set(checks.keys) }

  private static let checks: [String: @MainActor (Any) -> Bool] = [
    "ChallengeWin.kind": check(
      ChallengeWin.self, isNew: { $0.kind == .unrecognized },
      isLeftOut: { win in
        var (new, challenge) = (win, win)
        (new.title, challenge.title, challenge.kind) = (nil, nil, .boss)
        return new.name == challenge.name
      }),
    "ChapterMindMapStatus.status": check(
      ChapterMindMap.Status.self, isNew: { $0 == .unavailable }, isLeftOut: { !$0.isOnItsWay }),
    "ChapterMindMap.status": check(
      ChapterMindMap.self, isNew: { $0.status == .unavailable },
      isLeftOut: { !$0.canMakeNow && !$0.needsAttention }),
    "ExamSpeakingFeedback.criteria.standing": check(
      ExamSpeakingSteps.Grade.self, isNew: { $0.standing == .unrecognized },
      isLeftOut: { ExamCriteriaStep.standingText($0.standing, level: .b2) == nil }),
    "GoalMindMap.status": check(
      GoalMindMaps.self, isNew: { !$0.chapters.isEmpty },
      isLeftOut: { maps in
        maps.chapters.count { $0.status == .unavailable } == 1
          && !maps.notMade.contains { $0.status == .unavailable }
      }),
    "MemoryFact.origin": unsourcedFact,
    "MemorySource.kind": unsourcedFact,
    "Mistake.cause": check(
      Components.Schemas.MistakeCause.self, isNew: { $0 == .unrecognized },
      isLeftOut: { $0.label == nil }),
    "OnboardingMission.key": sentMissions,
    "OnboardingMissions.finished": sentMissions,
    "OnboardingMissions.next.mission": sentMissions,
    "OnboardingMissions.next.step": sentMissions,
    "OnboardingStep.key": sentMissions,
    "OnboardingStepOpens": sentMissions,
    "OnboardingStep.blockedBy": { answer in
      let sent = parts(Components.Schemas.OnboardingMissions.self, in: answer)
        .compactMap { OnboardingMissions($0) }
      return check(
        OnboardingMissions.Step.self, isNew: { $0.blockedBy == .unrecognized },
        isLeftOut: { !$0.canOpen && $0.blockedReason(in: .courses) == nil })([answer, sent])
    },
    "PathSyllabusSubject.notPlannedReason": check(
      SyllabusSubject.self, isNew: { $0.notPlannedReason == unknownValue },
      isLeftOut: { saysOnlyNotPlanned($0.notPlannedReason) }),
    "PathSyllabusTopic.notPlannedReason": check(
      SyllabusSubject.Topic.self, isNew: { $0.notPlannedReason == unknownValue },
      isLeftOut: { saysOnlyNotPlanned($0.notPlannedReason) }),
    "ReadyLesson.kind": check(
      ReadyLesson.self, isNew: { $0.kind == .unrecognized },
      isLeftOut: { ReadyLessonRow.symbol($0.kind) == ReadyLessonRow.symbol(.learn) }),
    "SpeakingTask.role": check(
      Components.Schemas.SpeakingTask.self, isNew: { $0.role == .unrecognized },
      isLeftOut: { CharacterRow.role($0.role) == nil }),
    "SpeakingPaperTask.role": check(
      Components.Schemas.SpeakingPaperTask.self, isNew: { $0.role == .unrecognized },
      isLeftOut: { SpeakingPaperSection.role($0.role) == nil }),
    "TeachingChange.form": check(
      Components.Schemas.TeachingChange.self, isNew: { $0.form == .unrecognized },
      isLeftOut: { $0.form.title == nil }),
  ]

  /// A map's drawing is asked for by the name the API sent, so one added later loads like any other
  /// (`BaseMapStoreTests`).
  private static let asksForNewMap = check(
    LessonMapVisual.self, isNew: { $0.baseMapId == Contract.unknownValue }, isLeftOut: { _ in true }
  )

  private static let unknownValue = "__unknown_api_value__"

  /// An answer that carries the missions as sent is only ever read as `OnboardingMissions`, which
  /// goes without what this version doesn't know.
  private static let sentMissions = check(
    Components.Schemas.OnboardingMissions.self, isNew: { _ in true },
    isLeftOut: { sent in
      OnboardingMissions(sent).map { !"\($0)".contains("unrecognized") } == true
    })

  /// Its row says only its day.
  private static let unsourcedFact = check(
    MemoryFact.self, isNew: { $0.source == nil }, isLeftOut: { _ in true })

  private static func saysOnlyNotPlanned(_ reason: String?) -> Bool {
    planOutsideReason(reason, module: false) == planOutsideReason(nil, module: false)
  }

  private static func check<Part>(
    _ part: Part.Type, isNew: @escaping @MainActor (Part) -> Bool,
    isLeftOut: @escaping @MainActor (Part) -> Bool
  ) -> @MainActor (Any) -> Bool {
    { answer in
      let new = parts(part, in: answer).filter(isNew)
      return !new.isEmpty && new.allSatisfy(isLeftOut)
    }
  }

  private static func parts<Part>(_ part: Part.Type, in value: Any) -> [Part] {
    if let part = value as? Part { return [part] }
    return Mirror(reflecting: value).children.flatMap { parts(part, in: $0.value) }
  }
}
