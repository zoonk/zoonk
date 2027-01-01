import SwiftUI

/// What the sheet in front of the camera said, or what to do before the first one.
struct NowRead: View {
  let model: PileModel
  let hasRead: Bool
  /// The camera is on and nothing else is being read.
  let isWaiting: Bool

  var body: some View {
    if let stranger = model.stranger {
      heading(stranger.words)
    } else if let shown = model.shown {
      Shown(read: shown)
    } else if isWaiting {
      heading(
        hasRead
          ? Text("Hold the phone over the next test", tableName: "Teacher")
          : Text("Hold the phone over the first test", tableName: "Teacher"))
    }
  }

  private func heading(_ words: Text) -> some View {
    words.typeStyle(.stepHeading).accessibilityAddTraits(.updatesFrequently)
  }
}

/// What only a person can say about a sheet, in place of the camera, which rests until it's answered.
/// Whose it is comes first, since the rest is about somebody.
struct AskPerson: View {
  let book: PileBook
  let asked: AskedPage
  let model: PileModel
  let unread: [Pile.Student]

  /// One answered leaves the list, so how many there were is what it opened with.
  @State private var of: Int?

  var body: some View {
    Group {
      if let student = book.student(of: asked) {
        if asked.isBlank {
          AskBlank(student: student, model: model)
        } else if let doubt = asked.settled.doubts.first {
          let left = asked.settled.doubts.count
          let of = max(of ?? left, left)
          AskRow(doubt: doubt, student: student, place: (of - left + 1, of), model: model)
        }
      } else {
        AskOwner(nameStrip: asked.read.nameStrip, students: unread, model: model)
      }
    }
    .onAppear { of = asked.settled.doubts.count }
  }
}

extension Stranger {
  fileprivate var words: Text {
    switch self {
    case .otherTest(let className, let title):
      Text(
        "This one is from “\(title)”, \(className)", tableName: "Teacher",
        comment: "A sheet from another test: its name, then its class.")
    case .notInClass: Text("This sheet isn’t from this class", tableName: "Teacher")
    case .unknownTest: Text("This sheet is from another test", tableName: "Teacher")
    }
  }
}

/// A piece of paper this phone just cut out, which never leaves it.
private struct PaperPiece: View {
  let picture: GrayImage
  let label: Text

  @State private var drawn: CGImage?

  var body: some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl)

    ZStack {
      Color.white
      if let drawn { Image(drawn, scale: 1, label: label).resizable().scaledToFit() }
    }
    .frame(height: 80)
    .clipShape(shape)
    .overlay { shape.strokeBorder(Color(.border)) }
    .task(id: ObjectIdentifier(picture)) { drawn = picture.picture }
  }
}

private struct ScanQuestion<Art: View, Content: View>: View {
  let title: Text
  var line: Text?
  var isCentered = false
  @ViewBuilder let art: Art
  @ViewBuilder let content: Content

  var body: some View {
    ScrollView {
      VStack(alignment: isCentered ? .center : .leading, spacing: 24) {
        art
        VStack(alignment: isCentered ? .center : .leading, spacing: 8) {
          title.typeStyle(.pageTitle).accessibilityAddTraits(.isHeader)
          line?.typeStyle(.reading).foregroundStyle(.mutedForeground)
        }
        .multilineTextAlignment(isCentered ? .center : .leading)
        .fixedSize(horizontal: false, vertical: true)
        content
      }
      .taskColumn(alignment: isCentered ? .center : .leading)
    }
    .scrollBounceBehavior(.basedOnSize)
    .background(Color(.background))
  }
}

/// Two answers that weigh the same.
private struct TwoAnswers<Content: View>: View {
  @ViewBuilder let content: Content

  var body: some View {
    AccessibilityStack(spacing: 12, stackedSpacing: 8) { content }
      .buttonStyle(.outline)
      .controlSize(.extraLarge)
      .buttonSizing(.flexible)
  }
}

/// One row nobody could be sure of. The paper is in the teacher's hand, and only they know what it says.
private struct AskRow: View {
  let doubt: Doubt
  let student: Pile.Student
  let place: (current: Int, of: Int)
  let model: PileModel

  var body: some View {
    ScanQuestion(
      title: Text(
        "Question \(doubt.number): which one is it?", tableName: "Teacher",
        comment: "One row of a paper test the camera couldn't be sure of.")
    ) {
      HStack(spacing: 10) {
        PersonFace(
          person: FacePerson(id: student.personID, initials: student.name.initials), size: 36)
        Text(verbatim: student.name.short).typeStyle(.sectionTitle)
        Spacer()
        if place.of > 1 {
          Text("\(place.current) of \(place.of)", tableName: "Look")
            .typeStyle(.body.monospacedDigit())
            .foregroundStyle(.mutedForeground)
        }
      }
    } content: {
      PaperRow(shades: doubt.shades) { choice in model.answer { $0.answer(doubt.number, choice) } }

      TwoAnswers {
        Button {
          model.answer { $0.answer(doubt.number, nil) }
        } label: {
          Text(
            "Blank", tableName: "Teacher",
            comment: "[answer-status] A question a student didn't answer.")
        }
        Button {
          model.answer { $0.answer(doubt.number, nil, isBoth: true) }
        } label: {
          Text(
            "Both", tableName: "Teacher",
            comment: "[button] A student marked two answers to one question and meant both.")
        }
      }
    }
    .bottomBar {
      Button {
        model.forget()
      } label: {
        Text(
          "Read it again", tableName: "Teacher",
          comment: "[scan] Puts a paper test back in front of the camera.")
      }
      .buttonStyle(.outline)
    }
  }
}

/// The row as it stands on the paper, each circle as dark as it was read and each one a press. Paper is
/// paper in the dark too.
private struct PaperRow: View {
  private static let paper = Color(red: 0.97, green: 0.957, blue: 0.925)
  private static let ink = Color(red: 0.2, green: 0.188, blue: 0.165)
  /// From here on a bubble's letter is read in the paper's color.
  private static let dark = 0.5

  let shades: [Double]
  let pick: (Int) -> Void

  var body: some View {
    HStack(spacing: 8) {
      ForEach(shades.enumerated(), id: \.offset) { choice, shade in
        Button {
          pick(choice)
        } label: {
          Text(verbatim: letter(of: choice))
            .typeStyle(.section)
            .dynamicTypeSize(...DynamicTypeSize.xLarge)
            .foregroundStyle(shade >= Self.dark ? Self.paper : Self.ink)
            .frame(maxWidth: 80, maxHeight: 80)
            .aspectRatio(1, contentMode: .fit)
            .background(Self.ink.opacity(shade), in: .circle)
            .overlay { Circle().strokeBorder(Self.ink, lineWidth: 2) }
            .contentShape(.circle)
        }
        .buttonStyle(.press)
        .accessibilityValue(said(shade))
        .frame(maxWidth: .infinity)
      }
    }
    .padding(16)
    .background(Self.paper, in: .rect(cornerRadius: Radius.xxl, style: .continuous))
    .accessibilityElement(children: .contain)
    .accessibilityLabel(Text("The row on the paper", tableName: "Teacher"))
  }

  /// What the picture shows, to settle it by ear.
  private func said(_ shade: Double) -> Text {
    if shade == 0 {
      Text(
        "Not marked", tableName: "Teacher",
        comment: "VoiceOver: a circle a student left clean on a paper test.")
    } else if shade < Self.dark {
      Text(
        "Lightly marked", tableName: "Teacher",
        comment: "VoiceOver: a circle with a faint mark on a paper test, perhaps erased.")
    } else {
      Text(
        "Marked", tableName: "Teacher",
        comment: "VoiceOver: a circle a student filled in on a paper test.")
    }
  }
}

/// A sheet printed with no name on it, or a name the class doesn't have anymore.
private struct AskOwner: View {
  let nameStrip: GrayImage?
  let students: [Pile.Student]
  let model: PileModel

  var body: some View {
    ScanQuestion(title: Text("Whose is this?", tableName: "Teacher")) {
      if let nameStrip {
        PaperPiece(
          picture: nameStrip, label: Text("The top of the sheet", tableName: "Teacher"))
      }
    } content: {
      FaceWall(
        people: students.map { student in
          FaceWall.Person(id: student.personID, name: student.name) {
            model.answer { $0.studentID = student.id }
          }
        }
      )
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text("Students", tableName: "Teacher"))
    }
    .bottomBar {
      Button {
        model.forget()
      } label: {
        Text("Skip this one", tableName: "Teacher")
      }
      .buttonStyle(.outline)
    }
  }
}

/// Nothing is marked on it. Someone who wasn't there gets no zero for that.
private struct AskBlank: View {
  let student: Pile.Student
  let model: PileModel

  var body: some View {
    ScanQuestion(
      title: Text(
        "Was \(student.name.short) here?", tableName: "Teacher",
        comment: "Asks a teacher whether a student was in class."),
      line: Text("Nothing is marked on this one", tableName: "Teacher"), isCentered: true
    ) {
      PersonFace(
        person: FacePerson(id: student.personID, initials: student.name.initials), size: 104)
    } content: {
      TwoAnswers {
        Button {
          model.leaveOut()
        } label: {
          Text("Wasn’t here", tableName: "Teacher", comment: "A student who missed the test.")
        }
        Button {
          model.answer { $0.isBlank = false }
        } label: {
          Text(
            "Left it blank", tableName: "Teacher",
            comment: "A student who was there and answered nothing.")
        }
      }
    }
  }
}

/// Whose test isn't whole, before anybody reads a result. A page at the bottom of a bag is found now, or
/// never.
struct PagesLeft: View {
  let missing: [PileBook.MissingPages]
  let read: () -> Void
  let goOn: () -> Void

  var body: some View {
    let count = missing.reduce(0) { $0 + $1.pages.count }

    ScanQuestion(
      title: Text(
        "\(count) pages left to read", tableName: "Teacher",
        comment: "Pages of a class's paper tests nobody read yet.")
    ) {
      EmptyView()
    } content: {
      VStack(spacing: 0) {
        ForEach(missing) { one in
          ForEach(one.pages, id: \.self) { page in
            HStack(spacing: 14) {
              PersonFace(
                person: FacePerson(id: one.personID, initials: one.name.initials), size: 48)
              Text(verbatim: one.name.full)
                .typeStyle(.rowTitle)
                .frame(maxWidth: .infinity, alignment: .leading)
              Text(
                "Page \(page)", tableName: "Teacher",
                comment: "Which page of a student's paper test, from 1."
              )
              .typeStyle(.body)
              .foregroundStyle(.mutedForeground)
            }
            .padding(.vertical, 12)
            .accessibilityElement(children: .combine)
          }
        }
      }
    }
    .bottomBar {
      Button(action: goOn) {
        Text(
          "Go on without them", tableName: "Teacher",
          comment: "[button] Goes on to a test's results with some pages never read.")
      }
      .buttonStyle(.outline)
      Button(action: read) {
        Text(
          "Read them", tableName: "Teacher",
          comment: "[button] Goes back to the camera for the pages still to read.")
      }
      .buttonStyle(.mainAction)
    }
  }
}

/// Whose test was just read, and how it went.
private struct Shown: View {
  let read: ShownRead

  var body: some View {
    let isWhole = read.pagesRead == read.pagesOf

    HStack(spacing: 16) {
      PersonFace(
        person: FacePerson(id: read.personID, initials: read.name.initials), size: 52,
        isDone: isWhole)
      VStack(alignment: .leading, spacing: 2) {
        Text(verbatim: read.name.full).typeStyle(.stepHeading).lineLimit(1)
        let note = [score, note(isWhole: isWhole)].compactMap(\.self).filter { !$0.isEmpty }
          .joinedFacts()
        if !note.isEmpty {
          Text(verbatim: note).typeStyle(.body).foregroundStyle(.mutedForeground)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
    .accessibilityElement(children: .combine)
    .announcesStatus([read.name.full, note(isWhole: isWhole)].joinedFacts())
  }

  private var score: String? {
    read.score.map {
      String(
        localized: "\($0.got) of \($0.of)", table: "Teacher",
        comment: "A student's points in a test, of how many there were.")
    }
  }

  private func note(isWhole: Bool) -> String {
    [
      read.isAgain ? String(localized: "Already read", table: "Teacher") : nil,
      isWhole
        ? nil : String(localized: "Page \(read.pagesRead) of \(read.pagesOf)", table: "Teacher"),
      isWhole && read.waiting > 0
        ? String(localized: "\(read.waiting) written answers to check", table: "Teacher") : nil,
    ].compactMap(\.self).joinedFacts()
  }
}
