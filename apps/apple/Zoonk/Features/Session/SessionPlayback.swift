import Observation

/// What a finished task, or a skip that ended its set, tells one screen at a time, and what comes
/// next in its goal after it.
struct ToldStory: Hashable, Identifiable, Sendable {
  let id: String
  let beats: [StoryBeat]
  let goalID: String?
  let next: GoalNext?
  var held: HelpLimit?
  var soundsEnabled: Bool?
  /// The chapter whose test the end offers, after a run of easy lessons.
  var testOutChapterID: String?
}

extension ToldStory {
  init(_ moment: BlockMoment, beats: [StoryBeat]? = nil, soundsEnabled: Bool? = nil) {
    self.init(
      id: moment.blockId, beats: beats ?? moment.storyBeats(),
      goalID: moment.goalId ?? moment.finishedChapter?.goalId, next: moment.goalNext,
      held: moment.held?.helpLimit, soundsEnabled: soundsEnabled,
      testOutChapterID: moment.testOutOffer?.chapterId)
  }
}

/// What one window's session shows: the questions playing, the story the last task ended with, or a
/// stop that waits there. Each window's router keeps its own, so another window's task never
/// replaces the answer in progress here.
@MainActor
@Observable
final class SessionPlayback {
  private(set) var playing: StudyBlockPlace?
  /// The stop a tap on another screen opened the session on; nil for what comes next.
  private(set) var shownStop: StopPlace?
  private(set) var story: ToldStory?
  /// A task finished earlier, whose story is read back still and silent.
  private(set) var readback: StudyBlockPlace?

  func play(_ block: StudyBlockPlace) {
    leave()
    playing = block
  }

  func show(_ stop: StopPlace?) {
    leave()
    shownStop = stop
  }

  func show(readback: StudyBlockPlace) {
    leave()
    self.readback = readback
  }

  func tell(_ story: ToldStory?) {
    leave()
    self.story = story
  }

  func leave() {
    playing = nil
    shownStop = nil
    story = nil
    readback = nil
  }
}
