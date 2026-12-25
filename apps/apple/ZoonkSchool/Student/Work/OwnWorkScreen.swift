import SwiftUI
import ZoonkSchoolsAPI

/// Something to hand in, or what their teacher wrote about what they did.
struct OwnWorkPage: SchoolPage {
  let assignmentID: String
  let title: String

  var failureScreen: FailureScreen { .work }
  var screen: some View { OwnWorkScreen(page: self) }
}

private struct OwnWorkScreen: View {
  @Environment(\.scenePhase) private var scenePhase
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(SchoolRouter.self) private var router
  @State private var flow: HandInFlow?
  @State private var recorder = VoiceRecorder(
    maxDuration: HandInFlow.longestVoice / .seconds(1))
  @State private var way: FileWay?

  let page: OwnWorkPage

  /// Handed in now, the work would go without it.
  private var isRecording: Bool { recorder.isRecording || recorder.status == .acquiring }
  private var read: Resource<OwnWork> { dependencies.student.handIn[page.assignmentID] }

  var body: some View {
    OwnPage(page.title, read) { work in
      switch work {
      case .toHandIn(let work):
        if let flow, let task = flow.task {
          HandInSections(work: work, task: task, flow: flow, recorder: recorder, way: $way)
        }
      case .replied(let reply): RepliedSections(reply: reply)
      }
    }
    // The photos and the recordings are under what's written.
    .scrollDismissesKeyboard(.interactively)
    .bottomBar(note: note) { actions }
    .picksFiles($way) { flow?.add($0) }
    .task(id: read.value) { await take(read.value) }
    .onChange(of: scenePhase) { _, phase in if phase == .background { flow?.leave() } }
    .onVisitEnd {
      recorder.cancel()
      flow?.leave()
    }
  }

  private func take(_ work: OwnWork?) async {
    guard case .toHandIn(let work)? = work else { return }

    let flow =
      flow
      ?? HandInFlow(
        api: LiveHandInAPI(
          assignmentID: page.assignmentID, client: dependencies.client, cache: dependencies.cache,
          owner: dependencies.sessions.authenticatedSession, shown: read),
        draft: dependencies.drafts.draft("handIn.\(page.assignmentID)"))
    self.flow = flow
    await flow.take(HandInTask(work))
  }

  private var note: BarNote? {
    flow?.trouble.map { BarNote($0.words, reports: $0 == .notSaved ? .change : nil) }
  }

  @ViewBuilder private var actions: some View {
    switch read.value {
    case .toHandIn:
      if let flow {
        if flow.isOpen {
          BusyButton(isBusy: flow.isSending) {
            flow.handIn()
          } label: {
            Text("Hand it in", tableName: "Study")
          }
          .buttonStyle(.mainAction)
          .disabled((!flow.mayHandIn || isRecording) && !flow.isSending)
        } else if flow.task?.state == .handedIn, flow.task?.workID != nil {
          BusyButton(isBusy: flow.isSending) {
            flow.takeBack()
          } label: {
            Text(
              "Change it", tableName: "Study",
              comment: "Takes back something already handed in, to change it.")
          }
          .buttonStyle(.outline)
          ToToday()
        }
      }
    case .replied(let reply) where !reply.isDone:
      Button {
        if reply.kind == .lesson {
          router.open(SchoolLesson(assignmentID: page.assignmentID))
        } else {
          router.open(PracticePage(assignmentID: page.assignmentID))
        }
      } label: {
        StartLabel()
      }
      .buttonStyle(.mainAction)
    case .replied, nil: EmptyView()
    }
  }
}

extension HandInFlow.Trouble {
  @MainActor fileprivate var words: LocalizedStringResource {
    switch self {
    case .alreadyRead: LocalizedStringResource("Your teacher has read it already", table: "Study")
    case .notSaved: NotSavedLine.words
    case .notSent:
      LocalizedStringResource("That file didn’t get through. Try again.", table: "Study")
    case .otherKind:
      LocalizedStringResource("That kind of file can’t be handed in", table: "Study")
    case .tooBig:
      LocalizedStringResource(
        "That file is too big. The most is \(PickedFile.mostMegabytes) MB.", table: "Study")
    case .tooMany:
      LocalizedStringResource("\(PickedFile.mostFiles) files is the most", table: "Study")
    }
  }
}

/// What was asked, what they've put in, and the teacher's words when they come.
private struct HandInSections: View {
  let work: WorkToHandIn
  let task: HandInTask
  @Bindable var flow: HandInFlow
  let recorder: VoiceRecorder
  @Binding var way: FileWay?

  /// Once it's checked point by point, the reply already shows the text.
  private var isInReply: Bool { task.state == .checked && work.reply?.points.isEmpty == false }

  var body: some View {
    if let reply = work.reply, task.state != .handedIn {
      if !reply.words.isEmpty { Section { TeacherReplyWords(words: reply.words) } }
      if !reply.points.isEmpty { TextReply(reply: reply) }
    }

    // The parts of one page, a page's gap apart, rather than rows of one list.
    if !work.prompt.isEmpty {
      Section {
        Text(verbatim: work.prompt)
          .typeStyle(.reading)
          .listBlock()
      }
    }

    if !work.texts.isEmpty {
      Section {
        TextsFirst(texts: work.texts, startsOpen: flow.isOpen && work.text.isEmpty)
      }
    }

    if flow.isOpen, let points = work.readFor, !points.isEmpty {
      Section { ReadFor(points: points) }
    }

    if task.state == .handedIn { Section { WithTeacher() } }
    if task.asksText, !isInReply { Section { written } }
    if flow.isOpen, let note = flow.pageNote { Section { PageNoteLine(note: note) } }

    Section {
      WorkFiles(accepts: work.accepts, task: task, flow: flow, recorder: recorder, way: $way)
    }
  }

  @ViewBuilder private var written: some View {
    if flow.isOpen {
      WrittenAnswer(flow: flow)
    } else if !task.text.isEmpty {
      Text(verbatim: task.text)
        .typeStyle(.reading)
        .textSelection(.enabled)
        .listBlock()
    }
  }
}

private struct WithTeacher: View {
  private static let words = LocalizedStringResource(
    "Your teacher has it", table: "Study",
    comment: "A student handed something in and their teacher has it now.")

  var body: some View {
    HStack(spacing: 10) {
      Image(systemName: "checkmark")
        .foregroundStyle(Color(.success))
        .accessibilityHidden(true)
      Text(Self.words)
    }
    .typeStyle(.rowTitle)
    .announcesStatus(String(localized: Self.words))
    .listBlock()
  }
}

private struct WrittenAnswer: View {
  @Bindable var flow: HandInFlow
  @State private var isFocused = false

  var body: some View {
    MultilineTextField(
      text: $flow.text, limit: HandInFlow.mostText, lines: 7...Int.max,
      prompt: Text("Write here", tableName: "Study"),
      label: Text("Your answer", tableName: "Practice"), isFocused: $isFocused,
      paste: { edit in
        // Dictation and the keyboard's own words come in whole too, with nothing on the clipboard.
        if UIPasteboard.general.hasStrings { flow.pasted(String(edit.inserted)) }
        return false
      }
    )
    .environment(\.typeStyle, .reading)
    .fieldBorder(isFocused: isFocused)
    .listBlock()
  }
}

/// While a photo of a page becomes words, and after: they're the student's to put right.
private struct PageNoteLine: View {
  let note: HandInFlow.PageNote

  private var words: LocalizedStringResource {
    switch note {
    case .reading:
      LocalizedStringResource(
        "Reading your page…", table: "Study",
        comment: "A photo of a handwritten page is being turned into text.")
    case .typeIt:
      LocalizedStringResource(
        "Type this page, or hand in your paper", table: "Study",
        comment:
          "A student took a photo of their page, and no more photos are turned into text for them today. The photo itself is kept."
      )
    case .checkIt:
      LocalizedStringResource("Read it through and fix what the photo got wrong", table: "Study")
    }
  }

  var body: some View {
    Text(words)
      .typeStyle(.note.weight(.medium))
      .foregroundStyle(Color(.foreground))
      .announcesStatus(String(localized: words))
      .listBlock()
  }
}
