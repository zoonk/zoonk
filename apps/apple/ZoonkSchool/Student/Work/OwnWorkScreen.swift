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
  /// What the teacher wrote is read first, and another go is a press of its own.
  @State private var isAgain = false

  let page: OwnWorkPage

  /// Handed in now, the work would go without it.
  private var isRecording: Bool { recorder.isRecording || recorder.status == .acquiring }
  private var read: Resource<OwnWork> { dependencies.student.handIn[page.assignmentID] }
  private var isReading: Bool {
    guard !isAgain, flow?.isOpen == true, case .toHandIn(let work)? = read.value else {
      return false
    }
    return work.reply?.again == true
  }

  var body: some View {
    OwnPage(page.title, read, head: head) { work in
      switch work {
      case .toHandIn(let work):
        if let flow, let task = flow.task {
          HandInSections(
            work: work, task: task, flow: flow, isOpen: flow.isOpen && !isReading,
            isAgain: isAgain, recorder: recorder, way: $way)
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

  /// Its picture on Today: a lesson's own, a text's pencil, and the subject's for anything else.
  private func head(_ work: OwnWork) -> ThingHead<EmptyView> {
    switch work {
    case .toHandIn(let work):
      let day = work.dueOn.map {
        $0 >= work.today
          ? SchoolDay.by($0, today: work.today)
          : SchoolDay.inLine($0, today: work.today).labelCased(.appLanguage)
      }
      return ThingHead(
        work.title,
        art: work.readFor == nil
          ? .subject(work.subjectKey, languages: work.languages) : .kind(.writing), line: day)
    case .replied(let reply):
      return ThingHead(
        reply.title,
        art: .topic(reply.picture, kind: reply.kind == .practice ? .practice : .lesson))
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
        if isReading {
          Button {
            isAgain = true
          } label: {
            Text(
              "Try again", tableName: "Study",
              comment: "Takes a test they already handed in once more.")
          }
          .buttonStyle(.mainAction)
        } else if flow.isOpen {
          BusyButton(isBusy: flow.isSending) {
            flow.handIn()
          } label: {
            Text("Hand it in", tableName: "Study")
          }
          .buttonStyle(.mainAction)
          .disabled((!flow.mayHandIn || isRecording) && !flow.isSending)
        } else if flow.task?.state == .handedIn, flow.task?.workID != nil {
          BusyButton(isBusy: flow.isSending) {
            isAgain = true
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
  @Environment(SchoolSessions.self) private var sessions
  @Environment(\.listScroll) private var scroll
  @Bindable var flow: HandInFlow
  let isOpen: Bool
  /// They just pressed "Try again" or took it back.
  let isAgain: Bool
  let recorder: VoiceRecorder
  @Binding var way: FileWay?
  @State private var isWriting = false

  /// A text is written here, and so is anything with no other way. Else it's one of the pictures.
  private var hasBox: Bool {
    task.asksText
      && (isWriting || task.isText || work.accepts.count == 1 || !flow.text.isEmpty)
  }

  /// Read point by point, the reply already shows the text with the question over it.
  private var isInReply: Bool {
    !isOpen && task.state != .handedIn && work.reply?.points.isEmpty == false
  }

  /// One short line is the whole of its title, and isn't said again under it, except aloud to a child
  /// who doesn't read yet.
  private var isAllInTitle: Bool {
    sessions.current?.who.isYoung != true
      && Self.withoutEnd(work.prompt) == Self.withoutEnd(work.title)
  }

  private static func withoutEnd(_ words: String) -> Substring {
    let words = words.trimmingCharacters(in: .whitespacesAndNewlines)
    return words.dropLast(words.reversed().prefix { ".!:;,…".contains($0) }.count)
  }

  var body: some View {
    if let reply = work.reply, task.state != .handedIn {
      Group {
        if !reply.words.isEmpty {
          Section { TeacherReplyWords(words: reply.words, from: reply.from?.value1) }
        }
        if !reply.points.isEmpty {
          TextReply(reply: reply, prompt: isInReply ? work.prompt : "", isInBox: isOpen)
        }
      }
      // The box is under all of this, in a row the list hasn't made yet.
      .onChange(of: isAgain) { withAnimation { scroll?.scrollTo(WrittenAnswer.row, anchor: .top) } }
    }

    // The parts of one page, a page's gap apart, rather than rows of one list.
    if !work.prompt.isEmpty, !isInReply, !isAllInTitle {
      Section {
        HStack(alignment: .top, spacing: 16) {
          Text(verbatim: work.prompt)
            .typeStyle(isOpen ? .reading : .note)
            .foregroundStyle(isOpen ? Color(.foreground) : .mutedForeground)
            .frame(maxWidth: .infinity, alignment: .leading)
          HeardByYoung(words: work.prompt)
        }
        .listBlock()
      }
    }

    if !work.texts.isEmpty {
      Section {
        TextsFirst(texts: work.texts, startsOpen: isOpen && work.text.isEmpty)
      }
    }

    if isOpen, let points = work.readFor, !points.isEmpty {
      Section { ReadFor(points: points) }
    }

    if isOpen ? hasBox : !task.text.isEmpty && !isInReply { Section { written } }
    if isOpen, let note = flow.pageNote { Section { PageNoteLine(note: note) } }

    Section {
      WorkTiles(task: task, flow: flow, isOpen: isOpen)
      if isOpen {
        WaysToHandIn(
          accepts: work.accepts, flow: flow, recorder: recorder, way: $way,
          write: task.asksText && !hasBox ? { isWriting = true } : nil)
      }
    }

    if task.state == .handedIn { Section { WithTeacher() } }
  }

  @ViewBuilder private var written: some View {
    if isOpen {
      WrittenAnswer(flow: flow, startsHere: isWriting || isAgain)
    } else {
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
      DoneMark()
      Text(Self.words)
    }
    .typeStyle(.rowTitle)
    .announcesStatus(String(localized: Self.words))
    .listBlock()
  }
}

private struct WrittenAnswer: View {
  static let row = "writtenAnswer"

  @Bindable var flow: HandInFlow
  /// They just pressed "Write" or "Try again".
  let startsHere: Bool
  @State private var hasStarted = false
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
    .id(Self.row)
    .onAppear {
      // Once: scrolled away and back, it's read, and the keyboard would come up over it.
      if startsHere, !hasStarted {
        hasStarted = true
        isFocused = true
      }
    }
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
