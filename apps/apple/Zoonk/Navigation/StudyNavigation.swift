import SwiftUI

extension AppRouter {
  /// Nothing opens when it couldn't, or once the learner moved on, which comes back `obsolete` so
  /// nothing says it failed.
  static func openingTodayBlocks(today: TodayStore) -> BlockOpener {
    { blockID, router in
      let shown = router.shown
      let result = await today.open(blockID: blockID)

      guard shown == router.shown else {
        return .obsolete
      }

      if case .done(let destination) = result {
        router.openStudy(destination)
      }

      return result
    }
  }

  /// A lesson or a fight opens its own screen over the session, which goes on after it; questions
  /// play in the session, which comes to the front. `changed` opens nothing: the screen the learner
  /// tapped on draws what came back.
  func openStudy(_ destination: StudyDestination) {
    switch destination {
    case .questionBlock(let blockID, let sessionID):
      playback.play(StudyBlockPlace(sessionID: sessionID, blockID: blockID))
      open(.session)
    case .blockStory(let block):
      playback.show(readback: block)
      open(.session)
    case .upNext(let stop):
      playback.show(stop)
      open(.session)
    case .challenge(let planItemID, let sessionID):
      openStep(.challenge(planItemId: planItemID, sessionId: sessionID))
    case .checkpoint(let blockID, let sessionID):
      openStep(.checkpoint(blockId: blockID, sessionId: sessionID))
    case .essay(let blockID, let start):
      openStep(.essay(blockId: blockID, start: start))
    case .lesson(let lessonID, let sessionID, let blockID):
      openStep(.lesson(lessonId: lessonID, sessionId: sessionID, blockId: blockID))
    case .mistakesPractice(let blockID):
      openStep(.mistakePractice(.block(blockID)))
    case .mock(let blockID, let sessionID):
      openStep(.mock(blockId: blockID, sessionId: sessionID))
    case .examChoice:
      open(.mockChooser)
    case .subscription:
      present(.subscription)
    case .today:
      showRoot(of: .today)
    case .changed:
      break
    }
  }

  /// Main's link to a written lesson of the set: the lesson opens at once and its stop starts with
  /// its run.
  func openLesson(_ lessonID: String, startingStop stop: StopPlace) {
    openStep(.lesson(lessonId: lessonID, activated: true, stop: stop))
  }

  /// Something finished away from the session's screen (a skip that ended a set, a written answer),
  /// told there in its task's place; the session then goes on.
  func tell(_ story: ToldStory) {
    playback.tell(story)

    if !tasks.contains(.session) {
      dismissTask()
    }

    open(.session)
  }

  func tell(_ story: CompletionStory, goalID: String, next: GoalNext) {
    tell(
      ToldStory(
        id: "skip:\(story.shownBeats.first?.id ?? goalID)", beats: story.shownBeats, goalID: goalID,
        next: next))
  }

  /// A task's ✕. Leaving a step of the session leaves the session beneath it too, back to where the
  /// learner started it, as main's; finishing one closes only itself (`dismissTask`), so the session
  /// goes on.
  func leaveTask() {
    if tasks.last?.isSessionStep == true, tasks.dropLast().last == .session {
      task(at: tasks.count - 2).wrappedValue = nil
    } else {
      dismissTask()
    }
  }

  private func openStep(_ step: AppRoute) {
    // The stop under way, not the one a tap opened the session on before it.
    playback.leave()

    if tasks.contains(.session) {
      open(step)
    } else {
      open(step, over: .session)
    }
  }

  func open(_ opens: StudyMission.Opens, goalID: String) {
    switch opens.kind {
    case .pronunciation:
      open(.pronunciation(goalId: goalID))
    case .call:
      if let chapterID = opens.chapterId { open(.languageUnit(chapterId: chapterID)) }
    case .buddy:
      select(.buddy)
    case .mockChooser:
      open(.mockChooser)
    case .mistakePractice:
      open(.mistakePractice(.notebook))
    case .areaPractice:
      if let areaID = opens.areaId { open(.chapter(chapterId: areaID)) }
    case .stop:
      select(.plan)
    }
  }
}

extension AppRoute {
  /// A stop the session opens on its own screen. A lesson looked up from one, such as from a
  /// question, isn't: closing it goes back to the question.
  fileprivate var isSessionStep: Bool {
    switch self {
    case .lesson(_, let sessionId, _, _, _, let stop, _, _, _): sessionId != nil || stop != nil
    case .mistakePractice(let scope): scope.blockId != nil
    case .challenge, .checkpoint, .essay, .mock: true
    default: false
    }
  }
}

extension StudyMission.Opens {
  var stop: StopPlace? {
    guard kind == .stop, let goalId, let stopKey else { return nil }
    return StopPlace(goalID: goalId, stopKey: stopKey)
  }
}
