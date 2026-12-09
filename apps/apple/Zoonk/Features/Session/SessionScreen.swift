import SwiftUI

/// The window's session: the questions of a stop under way, the story a task ended with, or what
/// comes next.
struct SessionScreen: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(PlanStore.self) private var plans
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  /// An exam goal's questions can skip the Focus test's for today.
  private var examGoalID: String? {
    today.view.flatMap { $0.goal.kind == .exam ? $0.goal.id : nil }
  }

  var body: some View {
    let playback = router.playback

    ZStack {
      if let playing = playback.playing {
        QuestionBlockScreen(
          sessionId: playing.sessionID, blockId: playing.blockID,
          onFinished: { completion in
            let moment = try? StudyJSON.recode(completion, as: BlockMoment.self)
            playback.tell(moment.map { ToldStory($0) })

            if let moment {
              store.finished(moment)
            }
          },
          skipTestQuestions: examGoalID.map { goalID in
            SkipTestQuestionsAction(goalID: goalID) {
              let skipped = await plans.updateFocusTest(
                goalId: goalID, FocusTestControls(sessionQuestions: .skippedToday))

              if case .done = skipped { return true } else { return false }
            }
          },
          onGone: { playback.leave() }
        )
        .id(playing)
      } else {
        NavigationStack {
          SessionContent()
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
              ToolbarItem(placement: .cancellationAction) {
                Button(role: .close) {
                  dismiss()
                }
              }
            }
        }
      }
    }
    .onDisappear { playback.leave() }
  }

  /// What the set teaches, while Up next stands on its own; a story's bar holds only its dots.
  private var title: String {
    guard router.playback.story == nil, router.playback.readback == nil,
      case .set(let next)? = today.view?.next
    else { return "" }

    return next.set.title ?? ""
  }
}

private struct SessionContent: View {
  @Environment(AppRouter.self) private var router
  @Environment(TodayStore.self) private var today

  var body: some View {
    let playback = router.playback

    if let story = playback.story {
      SessionStory(story: story)
        .id(story.id)
    } else if let readback = playback.readback {
      SessionStoryReadback(block: readback)
        .id(readback)
    } else {
      upNext
        .loads(today.today)
    }
  }

  /// Drawn from Today, which a task closing over this screen reads again.
  @ViewBuilder
  private var upNext: some View {
    switch today.today.state {
    case .loaded(.goal(let view)):
      if let next = view.next.open {
        UpNextScreen(
          goalID: view.goal.id, read: next,
          stopKey: router.playback.shownStop.flatMap {
            $0.goalID == view.goal.id ? $0.stopKey : nil
          })
      } else {
        NothingNext()
      }
    case .loaded, .empty:
      NothingNext()
    case .failed:
      SessionLoadFailure()
    case .idle, .loading:
      ProgressView()
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
  }
}

/// Today says what there is to do when no stop is free to start.
private struct NothingNext: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.isCoveredByTask) private var isCovered

  var body: some View {
    Color.clear
      .onChange(of: isCovered, initial: true) { _, covered in
        if !covered { router.openStudy(.today) }
      }
  }
}

private struct SessionLoadFailure: View {
  @Environment(TodayStore.self) private var today

  var body: some View {
    PageLoadFailure(inBar: true) {
      Label {
        Text("The session didn't load", tableName: "Session", comment: "Load failed")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } retry: {
      await today.today.refresh()
    }
  }
}

/// The story after a task. It ends on Up next, drawn from what the task's result says comes next;
/// with nothing free to start, its last Continue goes to Today.
struct SessionStory: View {
  @Environment(AppRouter.self) private var router

  let story: ToldStory
  var testedOut = false
  var rematch: DuelRematch?
  var live = true
  var offer: (() -> AnyView)?
  /// A screen's own second action beside Continue, such as a fight's answers.
  var secondAction: ((StoryBeat) -> AnyView?)?
  /// Leaves the task that holds the story, before what it leads to opens.
  var onLeave: (() -> Void)?

  var body: some View {
    let upNext = story.goalID.flatMap { goalID in story.next?.open.map { (goalID, $0) } }

    if story.beats.isEmpty, upNext == nil {
      NothingNext()
    } else {
      told(upNext)
    }
  }

  private func told(_ upNext: (goalID: String, next: NextSet)?) -> some View {
    Story(
      beats: story.beats, goalID: story.goalID, testedOut: testedOut, rematch: rematch, live: live,
      soundsOverride: story.soundsEnabled,
      end: upNext.map { goalID, next in
        { end in
          AnyView(
            UpNextScreen(
              goalID: goalID, read: next, story: end, held: story.held,
              testOutChapterID: story.testOutChapterID, offer: offer, onLeave: onLeave))
        }
      },
      lastDetail: upNext == nil ? { AnyView(lastDetail) } : nil,
      secondAction: secondAction,
      onDone: {
        onLeave?()
        router.openStudy(.today)
      })
  }

  @ViewBuilder
  private var lastDetail: some View {
    offer?()

    if let chapterID = story.testOutChapterID {
      TestOutLine {
        onLeave?()
        router.open(.testOut(chapterId: chapterID))
      }
    }
  }
}

/// A task finished earlier: its story still and silent, then what comes next.
private struct SessionStoryReadback: View {
  @Environment(StudySessionStore.self) private var store
  @Environment(TodayStore.self) private var today

  let block: StudyBlockPlace

  var body: some View {
    let resource = store.blockStory(block)

    Group {
      switch resource.state {
      case .loaded(let story):
        told(story.shownBeats)
      case .idle, .loading:
        ProgressView()
          .frame(maxWidth: .infinity, maxHeight: .infinity)
      case .failed, .empty:
        told([])
      }
    }
    .loads(resource, refreshable: false)
  }

  private func told(_ beats: [StoryBeat]) -> some View {
    SessionStory(
      story: ToldStory(
        id: block.blockID, beats: beats, goalID: today.view?.goal.id, next: today.view?.next),
      live: false)
  }
}
