import SwiftUI

/// A text a teacher gave to read aloud.
struct ReadAloudPage: SchoolPage {
  let assignmentID: String

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .read }
  var screen: some View { ReadAloudScreen(assignmentID: assignmentID) }
}

/// Read, then how it went.
private struct ReadAloudScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @State private var reading: ReadingAloud?

  let assignmentID: String

  var body: some View {
    let read = dependencies.student.reading[assignmentID]

    Group {
      if let text = read.value, let reading {
        ReadText(text: text, reading: reading)
      } else {
        StudyNotRead(read: read)
      }
    }
    .loads(read, refreshable: false)
    .onAppear {
      guard reading == nil else { return }
      reading = ReadingAloud(
        api: LiveReadingAPI(
          assignmentID: assignmentID, client: dependencies.client, cache: dependencies.cache,
          owner: dependencies.sessions.authenticatedSession, shown: read),
        microphone: SchoolMicrophone())
    }
  }
}

private struct ReadText: View {
  @Environment(\.scenePhase) private var scenePhase

  let text: TextToReadAloud
  let reading: ReadingAloud

  private var canListen: Bool { text.canListen && SchoolMicrophone.hasOne }

  /// What just ended, or how it went last time until they read it again.
  private var result: ReadingResult? {
    reading.result ?? (reading.isAgain || reading.isBusy ? nil : text.result)
  }

  private var onAgain: (() -> Void)? {
    guard canListen else { return nil }
    return { reading.readAgain() }
  }

  var body: some View {
    StudyTask(title: text.title) {
      if let result {
        ReadingEnd(text: text, result: result, onAgain: onAgain)
      } else {
        page
      }
    }
    // Nobody is heard behind another page or another app.
    .onVisitEnd { reading.leave() }
    .onChange(of: scenePhase) { _, phase in if phase == .background { reading.leave() } }
    .onChange(of: reading.isBusy) { _, isBusy in
      UIApplication.shared.isIdleTimerDisabled = isBusy
    }
    .onDisappear { UIApplication.shared.isIdleTimerDisabled = false }
  }

  private var page: some View {
    FollowedText(text: text, at: reading.isReading ? reading.at : nil)
      // Its room is there from the start, so the text never moves when reading begins.
      .safeAreaInset(edge: .top, spacing: 0) {
        Meter(value: Double(reading.at), total: Double(max(text.words, 1)), height: 4)
          .accessibilityLabel(
            Text(
              "Read so far", tableName: "Study",
              comment: "How much of a text a child has read aloud so far.")
          )
          .opacity(reading.isReading ? 1 : 0)
          .frame(maxWidth: 680)
          .frame(maxWidth: .infinity)
          .scenePadding(.horizontal)
          .padding(.vertical, 6)
          .background(Color(.background))
      }
      .bottomBar(note: trouble.map { BarNote($0, reports: reading.step == .failed ? .line : nil) })
    {
      if canListen { actions } else { toTeacher }
    }
  }

  /// What went wrong, in words a child can act on. Nil while all is well.
  private var trouble: LocalizedStringResource? {
    switch reading.step {
    case .blocked: LocalizedStringResource("The microphone is off for this app", table: "Study")
    case .enough:
      LocalizedStringResource(
        "That’s a lot of reading. Rest your voice.", table: "Study",
        comment: "A child has read the same text aloud many times today.")
    case .failed:
      LocalizedStringResource("That didn’t get through. Read it again.", table: "Study")
    case .acquiring, .ending, .ready, .reading: nil
    }
  }

  /// Only for reading to a person: the school or the family said no, or this device can't listen.
  @ViewBuilder private var toTeacher: some View {
    Text(
      "Read this to your teacher", tableName: "Study",
      comment: "A child reads a text aloud to a person instead of the device."
    )
    .typeStyle(.rowTitle)
    .containerValue(\.isBarOwnLine, true)
    ToToday()
  }

  /// Starts, shows it's being heard, and ends.
  @ViewBuilder private var actions: some View {
    if reading.isReading {
      HeardNow(reading: reading)
        .containerValue(\.isBarOwnLine, true)
      BusyButton(isBusy: reading.step == .ending, icon: .stop) {
        reading.stop()
      } label: {
        Text("I’m done", tableName: "Study", comment: "[button] A child is done reading aloud.")
      }
      .buttonStyle(.mainAction)
    } else {
      BusyButton(isBusy: reading.step == .acquiring) {
        reading.start(words: text.words)
      } label: {
        Label {
          Text(
            "Read aloud", tableName: "Study",
            comment: "[button] Turns the microphone on for a child to read aloud.")
        } icon: {
          Image(systemName: "mic")
        }
      }
      .buttonStyle(.mainAction)
      .disabled(reading.step == .enough)
    }
  }
}

private struct HeardNow: View {
  private static let kept = 128
  private static let quietest: Float = -45

  let reading: ReadingAloud
  @State private var levels: [Double] = []

  var body: some View {
    LevelBars(levels: levels, color: Color(.foreground))
      .frame(height: 24)
      .frame(maxWidth: .infinity)
      .accessibilityHidden(true)
      .task {
        while (try? await Task.sleep(for: .milliseconds(60))) != nil {
          levels = (levels + [loudness]).suffix(Self.kept)
        }
      }
  }

  private var loudness: Double {
    guard reading.level > 0 else { return 0 }
    let decibels = 20 * log10(reading.level)
    return Double(min(1, max(0, (decibels - Self.quietest) / -Self.quietest)))
  }
}

/// A text in letters big enough to follow with a finger. While someone reads, what's behind them
/// goes quiet, so the first dark word is where they are. Nothing marks a word as wrong: that's for
/// afterward.
private struct FollowedText: View {
  /// Where the word they're on is kept: the upper half of the screen, so nobody has to scroll.
  private static let low = 0.55

  @Environment(\.accessibilityReduceMotion) private var reduceMotion
  @State private var position = ScrollPosition()
  @State private var places: [Int: CGRect] = [:]
  @State private var view = CGRect.zero
  @Environment(\.horizontalSizeClass) private var width

  let text: TextToReadAloud
  /// The next word to read, or nil while nobody reads.
  let at: Int?

  private var letters: TypeStyle {
    TypeStyle(
      size: width == .regular ? 30 : 24, relativeTo: .title2, weight: .medium, lineHeight: 1.7)
  }

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 24) {
        ForEach(Array(text.paragraphs.enumerated()), id: \.offset) { index, words in
          Text(shown(words))
            .typeStyle(letters)
            .frame(maxWidth: .infinity, alignment: .leading)
            .onGeometryChange(for: CGRect.self) {
              $0.frame(in: .named("text"))
            } action: {
              places[index] = $0
            }
        }

        if let author = text.author {
          Text(verbatim: author)
            .typeStyle(.note)
            .foregroundStyle(.mutedForeground)
        }
      }
      .environment(\.locale, Locale(identifier: text.language))
      .taskColumn(alignment: .leading)
      .coordinateSpace(.named("text"))
    }
    .scrollPosition($position)
    .onScrollGeometryChange(for: CGRect.self, of: \.visibleRect) { view = $1 }
    .onChange(of: at) { old, _ in
      if old == nil { position.scrollTo(edge: .top) } else { follow() }
    }
  }

  private func shown(_ words: [ReadWord]) -> AttributedString {
    words.reduce(into: AttributedString()) { shown, word in
      var piece = AttributedString(word.text)
      let isRead = at.map { word.index < $0 } ?? false
      piece.foregroundColor = isRead ? .mutedForeground : Color(.foreground)
      shown += piece
    }
  }

  /// A line's place is read from how much of its paragraph comes before it, which is a line off at
  /// most.
  private func follow() {
    guard let at, let index = text.paragraphs.firstIndex(where: { $0.contains { $0.index == at } }),
      let place = places[index], view.height > 0
    else {
      return
    }

    let words = text.paragraphs[index]
    let before = words.prefix { $0.index < at }.reduce(0) { $0 + $1.text.count }
    let all = max(1, words.reduce(0) { $0 + $1.text.count })
    let line = place.minY + place.height * CGFloat(before) / CGFloat(all)
    guard line - view.minY > view.height * Self.low else { return }

    withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.4)) {
      position.scrollTo(y: line - view.height * Self.low / 2)
    }
  }
}
