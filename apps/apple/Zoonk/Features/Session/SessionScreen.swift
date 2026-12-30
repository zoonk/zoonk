import SwiftUI

/// The window's session: the questions of a stop under way, the story a task ended with, or what
/// comes next.
struct SessionScreen: View {
  @Environment(\.dismiss) private var dismiss
  @Environment(AppRouter.self) private var router
  @Environment(StudySessionStore.self) private var store

  var body: some View {
    let playback = router.playback

    ZStack {
      if let playing = playback.playing {
        QuestionBlockScreen(
          sessionId: playing.sessionID, blockId: playing.blockID,
          onFinished: { completion in
            let moment = try? PracticeJSON.recode(completion, as: BlockMoment.self)
            playback.tell(moment.map { ToldStory($0) })

            if let moment {
              store.finished(moment)
            }
          }
        )
        .id(playing)
      } else {
        NavigationStack {
          SessionContent()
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
}

private struct SessionContent: View {
  @Environment(AppRouter.self) private var router
  @Environment(LearnStore.self) private var home

  var body: some View {
    let playback = router.playback

    if let story = playback.story {
      SessionStory(story: story)
        .id(story.id)
    } else if let readback = playback.readback {
      SessionStoryReadback(block: readback)
        .id(readback)
    } else {
      // Only here: a bar without its title also drops the dots a story puts in its place.
      upNext
        .loads(home.learn)
        .barName(Text(title))
    }
  }

  /// What the block teaches. A dated mock and the day's mistakes aren't part of the block.
  private var title: String {
    guard case .loaded(.goal(let view)) = home.sessionState(for: router.playback.shownStop),
      let next = view.sessionNext.open,
      let stop = next.startableStop(router.playback.shownStop?.stopKey) ?? next.next,
      !next.isOwn(stop)
    else { return "" }

    return next.block.title ?? ""
  }

  /// Drawn from Learn, which a task closing over this screen reads again.
  @ViewBuilder
  private var upNext: some View {
    switch home.sessionState(for: router.playback.shownStop) {
    case .loaded(.goal(let view)):
      if let next = view.sessionNext.open {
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
      PageLoading()
    }
  }
}

/// Learn says what there is to do when no stop is free to start.
private struct NothingNext: View {
  @Environment(AppRouter.self) private var router
  @Environment(\.isCoveredByTask) private var isCovered

  var body: some View {
    Color.clear
      .onChange(of: isCovered, initial: true) { _, covered in
        if !covered { router.openStudy(.learn) }
      }
  }
}

private struct SessionLoadFailure: View {
  @Environment(LearnStore.self) private var home

  var body: some View {
    PageLoadFailure(inBar: true) {
      Label {
        Text("This page didn’t load", tableName: "Session", comment: "Load failed")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } retry: {
      await home.learn.refresh()
    }
  }
}

/// The story after a task. It ends on Up next, drawn from what the task's result says comes next;
/// with nothing free to start, its last Continue goes to Learn.
struct SessionStory: View {
  @Environment(AppRouter.self) private var router

  let story: ToldStory
  var testedOut = false
  var rematch: DuelRematch?
  var live = true
  var offer: (() -> AnyView)?
  /// A screen's own options in the header's menu, such as a fight's answers.
  var menu: ((StoryBeat) -> AnyView?)?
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

  private func told(_ upNext: (goalID: String, next: StudyNext)?) -> some View {
    Story(
      beats: story.beats, testedOut: testedOut, rematch: rematch, live: live,
      soundsOverride: story.soundsEnabled,
      end: upNext.map { goalID, next in
        { end in
          AnyView(
            UpNextScreen(
              goalID: goalID, read: next, story: end, held: story.held, offer: offer,
              onLeave: onLeave))
        }
      },
      lastDetail: upNext == nil ? { AnyView(lastDetail) } : nil,
      menu: menu,
      onDone: {
        onLeave?()
        router.openStudy(.learn)
      })
  }

  @ViewBuilder
  private var lastDetail: some View {
    offer?()
  }
}

/// A task finished earlier: its story still and silent, then what comes next.
private struct SessionStoryReadback: View {
  @Environment(StudySessionStore.self) private var store
  @Environment(LearnStore.self) private var home

  let block: StudyBlockPlace

  var body: some View {
    let resource = store.blockStory(block)

    Group {
      switch resource.state {
      case .loaded(let story):
        told(story.shownBeats)
      case .idle, .loading:
        PageLoading()
      case .failed, .empty:
        told([])
      }
    }
    .loads(resource, refreshable: false)
  }

  private func told(_ beats: [StoryBeat]) -> some View {
    SessionStory(
      story: ToldStory(
        id: block.blockID, beats: beats, goalID: home.view?.goal.id, next: home.view?.sessionNext),
      live: false)
  }
}
