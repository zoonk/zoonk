import SwiftUI

/// Where the day's study ends: the day's end after its last task (Done for today, the goal's
/// number, Tomorrow), or "Done for now" when the learner stopped with steps left. The first visit
/// is claimed, so only it plays.
struct SessionSummaryView: View {
  @Environment(\.scenePhase) private var scenePhase
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(AppRouter.self) private var router
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  let sessionID: String
  let stopped: Bool
  var isExplicit = false

  @State private var action = VisitRequest<Bool>()
  @State private var visit = VisitRequest<MutationResult<SummaryVisitDecision>>()
  @State private var visitID = UUID()
  private var isBusy: Bool { action.isRunning }
  private var failed: Bool { action.outcome ?? false }
  @State private var reminderOffer: ReminderOfferState?

  private var isVisible: Bool {
    let route: AppRoute = isExplicit ? .sessionSummary(sessionId: sessionID) : .session

    return scenePhase == .active && router.tasks.last == route
      && !router.isHidden(taskAt: router.tasks.count - 1) && router.sheet == nil
  }

  /// A Stop that settled the day ends it as a finished day does.
  private var showsStopped: Bool {
    stopped && store.summary(id: sessionID).value?.finished != true
  }

  private var decision: SummaryVisitDecision? {
    if case .done(let decision) = visit.outcome { decision } else { nil }
  }

  var body: some View {
    let session = store.session(id: sessionID)
    let summary = store.summary(id: sessionID)
    let dayIsReady = stopped || isExplicit || session.freshValue.map { $0.nextBlock == nil } == true
    let isReady = isVisible && dayIsReady && summary.freshValue != nil
    let unfinished = !stopped && summary.freshValue?.finished == false
    let dayChanged = unfinished || decision == .notReady
    let leave = dayChanged || (decision == .seen && !isExplicit)

    Group {
      if let decision, decision == .first || (isExplicit && decision == .seen), !unfinished,
        let value = summary.value
      {
        content(value)
          .environment(\.celebrates, decision == .first)
      } else if case .failed = visit.outcome {
        loadFailure { claimVisit() }
      } else if !dayIsReady, case .failed = session.freshState {
        loadFailure { await session.refresh() }
      } else if case .failed = summary.freshState {
        loadFailure { await summary.refresh() }
      } else {
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
      }
    }
    .loads(summary)
    .onChange(of: isReady && !unfinished ? visitID : nil, initial: true) { _, readyVisitID in
      if readyVisitID != nil, visit.outcome == nil, !visit.isRunning {
        claimVisit()
      }
    }
    .onChange(of: isReady && !isBusy && leave, initial: true) { _, shouldLeave in
      if shouldLeave {
        if dayChanged { today.today.invalidate() }
        router.openStudy(.today)
      }
    }
    .onChange(of: summary.value?.reminderOffer, initial: true) { _, offer in
      if let offer, reminderOffer == nil {
        reminderOffer = ReminderOfferState(
          time: ReminderTime.rounded(offer.time), timeZone: offer.timeZone)
      }
    }
    .onDisappear {
      action.leave()
      visit.leave()
    }
  }

  private func loadFailure(retry: @escaping @MainActor () async -> Void) -> some View {
    PageLoadFailure {
      Label {
        Text("The summary didn't load", tableName: "Session", comment: "Load failed")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } retry: {
      await retry()
    }
  }

  private func claimVisit() {
    visit.run {
      let result = await store.claimSummaryVisit(
        sessionID: sessionID, visitID: visitID, kind: showsStopped ? .stopped : .finished)

      if case .obsolete = result { return nil }

      return result
    }
  }

  private func endVisit() {
    visit.leave()
    visitID = UUID()
  }

  @ViewBuilder
  private func content(_ summary: SessionSummary) -> some View {
    if showsStopped {
      let day = store.session(id: sessionID).value

      DayStopped(
        summary: summary, day: day, isBusy: isBusy, failed: failed,
        keepGoing: { keepGoing($0) })
    } else {
      DayEnd(
        summary: summary, goalKind: learner.summary.value?.shownGoal?.kind,
        firstVisit: decision == .first, reminderOffer: $reminderOffer)
    }
  }

  /// Opens the next block, as the next stop's button does.
  private func keepGoing(_ next: StudyBlock) {
    action.run {
      var failed = false

      let result = await today.open(next, as: .next, sessionID: sessionID)
      guard !Task.isCancelled else { return nil }

      switch result {
      case .done(.session), .done(.lessonWait):
        // The next stop shows the step, and follows a lesson being written.
        endVisit()
        router.playback.resume(sessionID: sessionID)
      case .done(let destination) where !Task.isCancelled:
        endVisit()
        router.playback.resume(sessionID: sessionID)
        router.openStudy(destination)
      case .failed:
        failed = true
      case .done, .obsolete:
        break
      }

      return failed
    }
  }
}
