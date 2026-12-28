import SwiftUI
import UniformTypeIdentifiers

/// A pile of one test's answer sheets, read through the camera. `title` is the test's.
struct PilePage: SchoolPage {
  let assignmentID: String
  let title: String

  var isTask: Bool { true }
  var failureScreen: FailureScreen { .tests }
  var screen: some View { PileScreen(page: self) }
}

private struct PileScreen: View {
  @Environment(SchoolDependencies.self) private var dependencies
  @Environment(\.dismiss) private var dismiss

  let page: PilePage

  var body: some View {
    let store = dependencies.teacher.tests
    let read = store.pile(page.assignmentID)

    NavigationStack {
      Group {
        switch read.state {
        case .loaded(let pile): PileReading(pile: pile, store: store)
        case .failed, .empty: PageNotRead(read)
        case .idle, .loading: PageLoading()
        }
      }
      .taskTitle(Text(withSigns: page.title))
      .taskClose { CloseButton { dismiss() } }
    }
    // What this device kept is on the screen before the school answers.
    .task { await store.restore(page.assignmentID) }
    .loads(read, refreshable: false)
  }
}

/// One after another with no tapping. It stops only for a mark it isn't sure of or a sheet with no
/// name. No picture is kept or sent but what a student wrote in words.
private struct PileReading: View {
  @Environment(\.dismiss) private var dismiss
  @State private var model: PileModel
  @State private var hasCamera = true
  @State private var isPicking = false
  @State private var files: [URL] = []

  let pile: Pile
  let store: TestsStore

  init(pile: Pile, store: TestsStore) {
    self.pile = pile
    self.store = store
    _model = State(
      initialValue: PileModel(store: store, assignmentID: pile.assignmentID))
  }

  var body: some View {
    Group {
      if let book = model.book { reading(book) } else { PageLoading() }
    }
    .onChange(of: pile, initial: true) { model.open(pile) }
    .onChange(of: store.refused(pile.assignmentID), initial: true) { _, refused in
      Task { await model.putBack(refused) }
    }
    // The teacher looks at the pile and not at the phone, so it says it's ready for the next one.
    .onChange(of: model.ticks) { Sounds.shared.play(.select) }
    .fileImporter(
      isPresented: $isPicking, allowedContentTypes: [.pdf, .image], allowsMultipleSelection: true
    ) { picked in
      if case .success(let picked) = picked { files = picked }
    }
    .task(id: files) { if !files.isEmpty { await model.read(files) } }
    .alert(
      Text("There’s no sheet of this test in that file", tableName: "Teacher"),
      isPresented: $model.hasNoSheet
    ) {
    }
  }

  private func reading(_ book: PileBook) -> some View {
    let read = book.count
    let isAllRead = read.count == read.of
    let asked = book.asked.first
    // Somebody is away on most test days, so the way on doesn't wait for the last one.
    let isMostRead = read.count > 0 && read.count * 2 >= read.of

    return GeometryReader { room in
      let isWide = room.size.width > room.size.height
      let layout =
        isWide
        ? AnyLayout(HStackLayout(spacing: 0)) : AnyLayout(VStackLayout(spacing: 0))

      layout {
        if !isAllRead || asked != nil {
          SheetsCamera(
            book: book, model: model, isPaused: asked != nil || model.isReadingFile
          ) { hasCamera = false }
        }

        panel(book, read, asked, isAllRead: isAllRead)
          .frame(width: isWide && !(isAllRead && asked == nil) ? 360 : nil)
          // Large text never covers the camera whole.
          .frame(maxHeight: isWide || (isAllRead && asked == nil) ? nil : room.size.height * 0.6)
          .fixedSize(horizontal: false, vertical: !isWide && !(isAllRead && asked == nil))
      }
    }
    .bottomBar {
      if isMostRead, asked == nil, !model.isReadingFile {
        Button {
          dismiss()
        } label: {
          Text(
            "Done", tableName: "Teacher",
            comment: "[button] Ends what a person was doing and closes it.")
        }
        .buttonStyle(.mainAction)
      }
    }
  }

  private func panel(
    _ book: PileBook, _ read: PileBook.Count, _ asked: AskedPage?, isAllRead: Bool
  ) -> some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 20) {
        NowRead(
          book: book, asked: asked, model: model, isWaiting: !isAllRead && !model.isReadingFile,
          unread: read.unread)

        if asked == nil {
          missing(book)
          Progress(
            read: read, hasCamera: hasCamera, isReading: model.isReadingFile,
            pickFile: isAllRead ? nil : { isPicking = true })
        }

        if store.onDevice(pile.assignmentID).contains(where: \.wasTried) { SavedOnDevice() }
      }
      .padding(.vertical, 20)
      .frame(maxWidth: .infinity, alignment: .leading)
      .listRowEdges()
      .pageColumnFrame()
    }
    .scrollBounceBehavior(.basedOnSize)
  }

  /// Whose test isn't whole yet. A page left at the bottom of a bag is found now, or never.
  @ViewBuilder
  private func missing(_ book: PileBook) -> some View {
    // The one just read says it by itself.
    let missing = book.missing.filter { $0.sheet != model.shown?.sheet }

    if !missing.isEmpty {
      VStack(alignment: .leading, spacing: 4) {
        ForEach(missing) { one in
          ForEach(one.pages, id: \.self) { page in
            FactLine(symbol: "exclamationmark.circle", color: .warning) {
              Text(
                "\(one.name.full): page \(page) is missing", tableName: "Teacher",
                comment: "A student, then a page of their test.")
            }
          }
        }
      }
      .typeStyle(.body)
    }
  }
}

/// How much of the pile is read, and the way in for a school's scanner.
private struct Progress: View {
  let read: PileBook.Count
  let hasCamera: Bool
  let isReading: Bool
  let pickFile: (() -> Void)?

  var body: some View {
    let words = Text("Read a file from a scanner", tableName: "Teacher")

    HStack(spacing: 16) {
      VStack(spacing: 8) {
        Meter(value: Double(read.count), total: Double(max(read.of, 1)))
          .accessibilityHidden(true)
        HStack {
          DayDetail(
            words: String(
              localized: "\(read.count) read", table: "Teacher",
              comment: "How many tests of a pile were read."))
          Spacer()
          DayDetail(words: read.of.formatted())
        }
        .accessibilityElement(children: .combine)
      }

      if let pickFile, hasCamera {
        BusyButton(isBusy: isReading, action: pickFile) {
          Label {
            words
          } icon: {
            Image(systemName: "doc.viewfinder")
          }
          .labelStyle(.iconOnly)
        }
        .buttonStyle(.ghost.icon.onEdge(.trailing))
      }
    }

    // With no camera here, it's the way to read them.
    if let pickFile, !hasCamera {
      BusyButton(isBusy: isReading, action: pickFile) { words }
        .buttonStyle(.outline)
    }
  }
}

/// The camera over a pile, with the sheet's edge and a ring on every mark it read. While it's paused, a
/// person is answering.
private struct SheetsCamera: View {
  private static let ringShare = 0.011
  private static let lineShare = 0.004

  /// The sheet being looked at, and by which reader: the pile may have changed since.
  private struct Look: Sendable {
    let seen: SeenPaper
    let reader: PileReader
  }

  @State private var last: (reading: SheetReading, size: CGSize)?

  let book: PileBook
  let model: PileModel
  let isPaused: Bool
  let missing: () -> Void

  var body: some View {
    if let reader = model.reader {
      PaperCamera(
        label: Text("The tests, through this device’s camera", tableName: "Teacher"),
        off: Text("The camera is off here. Turn it on to read the tests.", tableName: "Teacher"),
        missing: missing, isReading: !isPaused,
        read: { Look(seen: reader.read($0), reader: reader) }, seen: follow
      ) {
        if let last, !isPaused {
          Canvas { context, size in draw(last.reading, OnView(size, picture: last.size), &context) }
        }
      }
      // Another reader's camera starts with it.
      .id(ObjectIdentifier(reader))
    }
  }

  private func follow(_ look: Look, in size: CGSize) {
    if case .sheet(let reading, _) = look.seen { last = (reading, size) } else { last = nil }
    model.see(look.seen, by: look.reader)
  }

  private func draw(_ reading: SheetReading, _ onView: OnView, _ context: inout GraphicsContext) {
    let long = max(context.clipBoundingRect.width, context.clipBoundingRect.height)
    let line = long * Self.lineShare
    context.stroke(
      onView.path(around: reading.outline), with: .color(.white.opacity(0.8)),
      style: StrokeStyle(lineWidth: line, lineJoin: .round))

    for row in reading.rows {
      guard let answer = row.answer, row.bubbles.indices.contains(answer) else { continue }
      let center = onView.point(row.bubbles[answer])
      let reach = long * Self.ringShare
      let isRight = book.isRight(reading.variant, row.number, answer)
      context.stroke(
        Path(
          ellipseIn: CGRect(
            x: center.x - reach, y: center.y - reach, width: 2 * reach, height: 2 * reach)),
        with: .color(isRight ? .success : .warning), lineWidth: line)
    }
  }
}
