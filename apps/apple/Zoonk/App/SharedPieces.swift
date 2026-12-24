import SwiftUI

/// What Zoonk hands the pieces it shares with the schools' app (`ZoonkShared`), which name none of
/// the learner's stores.
struct SharedPieces: ViewModifier {
  @Environment(LearnerSummaryStore.self) private var learner

  let dependencies: AppDependencies

  func body(content: Content) -> some View {
    content
      .environment(dependencies.baseMapStore)
      .environment(dependencies.voice.player)
      .environment(\.codeRuns, dependencies.codeRuns)
      .environment(\.helpLimitWords, .subscriptions)
      .environment(\.imageLoader, dependencies.imageLoader)
      .environment(\.lessonAudio, .speech(dependencies.voice.player))
      .environment(\.lessonBuddy, buddy)
      .environment(\.playPreferences, dependencies.playPreferences)
      .environment(\.storeUpdate, AppUpdate.shared)
  }

  private var buddy: LessonBuddy {
    let summary = learner.summary.value

    return LessonBuddy(
      look: summary?.buddy ?? BuddyLook(), name: learner.buddyDisplayName,
      isKnown: summary != nil, answers: summary?.identity.isAnonymous != true)
  }
}

extension HelpLimitWords {
  static let subscriptions = HelpLimitWords(
    notice: { limit, kind, actionSize in
      AnyView(LimitNotice(limit: limit, kind: kind, actionSize: actionSize))
    },
    said: { limit, kind in limit.words(kind).said },
    isBack: HelpLimit.tryAgainNow)
}

extension PlayPreferences {
  convenience init(_ settings: SettingsStore) {
    self.init(
      resources: [settings.preferences],
      soundsEnabled: { settings.preferences.value?.soundsEnabled },
      leftHanded: { settings.preferences.value?.leftHanded },
      saveLeftHanded: { _ = await settings.updatePreferences(.leftHanded($0)) })
  }
}
