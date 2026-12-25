import SwiftUI

/// What the sheet in front of the camera said, or what a person has to say about it.
struct NowRead: View {
  let book: PileBook
  let asked: AskedPage?
  let model: PileModel
  /// The camera is on and nothing else is being read.
  let isWaiting: Bool
  let unread: [Pile.Student]

  var body: some View {
    if let asked {
      if let name = book.name(of: asked) {
        if asked.isBlank {
          AskBlank(name: name.full, model: model)
        } else if let doubt = asked.settled.doubts.first {
          AskRow(doubt: doubt, name: name.short, model: model)
        }
      } else {
        AskOwner(nameStrip: asked.read.nameStrip, students: unread, model: model)
      }
    } else if let stranger = model.stranger {
      heading(stranger.words)
    } else if let shown = model.shown {
      Shown(read: shown)
    } else if isWaiting {
      heading(Text("Hold the phone over the first test", tableName: "Teacher"))
    }
  }

  private func heading(_ words: Text) -> some View {
    words.typeStyle(.section).accessibilityAddTraits(.updatesFrequently)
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

/// One row nobody could be sure of: the piece of paper, and what it says.
private struct AskRow: View {
  let doubt: Doubt
  let name: String
  let model: PileModel

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      HStack(alignment: .firstTextBaseline, spacing: 12) {
        Text(
          "Question \(doubt.number): which one is it?", tableName: "Teacher",
          comment: "One row of a paper test the camera couldn't be sure of."
        )
        .typeStyle(.section)
        .frame(maxWidth: .infinity, alignment: .leading)
        DayDetail(words: name)
      }

      if let piece = doubt.piece {
        PaperPiece(picture: piece, label: Text("The row on the paper", tableName: "Teacher"))
      }

      FlowLayout(spacing: 8) {
        ForEach(0..<doubt.bubbles, id: \.self) { choice in
          Button {
            model.answer { $0.answer(doubt.number, choice) }
          } label: {
            Text(verbatim: letter(of: choice)).frame(minWidth: 24)
          }
        }

        Button {
          model.answer { $0.answer(doubt.number, nil) }
        } label: {
          Text(
            "Blank", tableName: "Teacher",
            comment: "[answer-status] A question a student didn't answer.")
        }
      }
      .buttonStyle(.outline)
      .controlSize(.large)

      Button {
        model.forget()
      } label: {
        Text("Read this sheet again", tableName: "Teacher")
      }
      .buttonStyle(.ghost.onEdge(.leading))
    }
  }
}

/// A sheet printed with no name on it, or a name the class doesn't have anymore.
private struct AskOwner: View {
  let nameStrip: GrayImage?
  let students: [Pile.Student]
  let model: PileModel

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      Text("Whose test is this?", tableName: "Teacher").typeStyle(.section)

      if let nameStrip {
        PaperPiece(
          picture: nameStrip, label: Text("The top of the sheet", tableName: "Teacher"))
      }

      FlowLayout(spacing: 8) {
        ForEach(students) { student in
          Button {
            model.answer { $0.studentID = student.id }
          } label: {
            Text(verbatim: student.name.short)
          }
        }
      }
      .buttonStyle(.outline)
      .controlSize(.large)
      .accessibilityElement(children: .contain)
      .accessibilityLabel(Text("Students", tableName: "Teacher"))

      Button {
        model.forget()
      } label: {
        Text("Skip this sheet", tableName: "Teacher")
      }
      .buttonStyle(.ghost.onEdge(.leading))
    }
  }
}

/// Nothing is marked on it. Someone who wasn't there gets no zero for that.
private struct AskBlank: View {
  let name: String
  let model: PileModel

  var body: some View {
    VStack(alignment: .leading, spacing: 16) {
      VStack(alignment: .leading, spacing: 2) {
        Text(verbatim: name).typeStyle(.body).foregroundStyle(.mutedForeground)
        Text("Nothing is marked on this one", tableName: "Teacher").typeStyle(.section)
      }

      AccessibilityStack(spacing: 8, stackedSpacing: 8) {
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
      .buttonStyle(.outline)
      .controlSize(.large)
      .buttonSizing(.flexible)
    }
  }
}

/// Whose test was just read, and how it went.
private struct Shown: View {
  let read: ShownRead

  var body: some View {
    let isWhole = read.pagesRead == read.pagesOf

    HStack(spacing: 16) {
      VStack(alignment: .leading, spacing: 2) {
        Text(verbatim: read.name.full).typeStyle(.section).lineLimit(1)
        if let score = read.score {
          BigQuantity(
            String(
              localized: "\(score.got) of \(score.of)", table: "Teacher",
              comment: "How many students are here, of how many in the class."),
            style: .heroTitle)
        }
        let note = note(isWhole: isWhole)
        if !note.isEmpty {
          Text(verbatim: note).typeStyle(.body).foregroundStyle(.mutedForeground)
        }
      }
      .frame(maxWidth: .infinity, alignment: .leading)

      if isWhole { DoneMark().typeStyle(.section) }
    }
    .accessibilityElement(children: .combine)
    .announcesStatus([read.name.full, note(isWhole: isWhole)].joinedFacts())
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
