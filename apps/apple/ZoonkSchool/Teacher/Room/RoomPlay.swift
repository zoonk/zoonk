import SwiftUI

/// The letter over a choice, as on a card.
func letter(of choice: Int) -> String {
  String(Character(Unicode.Scalar(UInt8(65 + min(max(choice, 0), 25)))))
}

extension RoomQuestion {
  /// Each choice's words. True or false has the app's own.
  var choiceWords: [String] {
    options ?? [
      String(
        localized: "True", table: "Teacher", comment: "The answer to a true or false question."),
      String(
        localized: "False", table: "Teacher", comment: "The answer to a true or false question."),
    ]
  }
}

/// One question at a time: in the teacher's hand first, then the room through the camera, then what
/// the room said.
struct RoomPlay: View {
  @Environment(\.dismiss) private var dismiss
  /// Which question's cards are being read, so the next one starts with its words.
  @State private var readingID: String?

  let run: RoomRun
  let store: RoomStore

  var body: some View {
    let isReading = run.usesCards && readingID == run.current.id && !run.current.isShown

    Group {
      if isReading {
        CardsView(run: run, store: store)
      } else {
        AskedView(run: run, store: store) { readingID = run.current.id }
          .id(run.current.id)
      }
    }
    .taskTitle(
      Text(
        "\(run.asked.count) of \(run.length)", tableName: "Teacher",
        comment: "Which question a class is on, of how many.")
    )
    .taskClose { CloseButton { if isReading { readingID = nil } else { dismiss() } } }
  }
}

private struct AskedView: View {
  let run: RoomRun
  let store: RoomStore
  let readCards: () -> Void

  @State private var counting: Counting?

  /// A number of hands being picked: for a choice, or in a race for a table.
  private struct Counting: Identifiable {
    let id: Int
    let most: Int
  }

  var body: some View {
    let asked = run.current

    ZoonkList {
      Section {
        QuestionInRoom(
          question: run.question, isShown: asked.isShown,
          // Asked out loud, with nobody's hands counted, there's nothing to draw.
          bars: asked.isShown && !run.countsTables && asked.answered > 0
            ? asked.bars(run.question) : nil,
          hands: run.usesCards || run.isRace || asked.isShown ? nil : asked.hands
        ) { counting = Counting(id: $0, most: run.room.here.count) }
        .listBlock()
      }

      Section {
        if asked.isShown, run.countsTables {
          TableHands(run: run) { counting = Counting(id: $0, most: run.teams[$0].count) }
            .listBlock()
        }
      }

      Section {
        if asked.isShown, run.isRace { RaceTrack(places: run.places).listBlock() }
      }
    }
    .bottomBar {
      if asked.isShown {
        if run.hasNext {
          Button {
            store.change { $0.finish() }
          } label: {
            finish
          }
          .buttonStyle(.outline)
        }

        Button {
          store.change { $0.next() }
        } label: {
          if run.hasNext {
            Text(
              "Next question", tableName: "Teacher",
              comment: "[quiz] On a button. Goes to the next question.")
          } else {
            finish
          }
        }
        .buttonStyle(.mainAction)
      } else if run.usesCards {
        Button(action: readCards) {
          Label {
            Text("Read the cards", tableName: "Teacher")
          } icon: {
            Image(systemName: "qrcode.viewfinder")
          }
        }
        .buttonStyle(.mainAction)
      } else {
        Button {
          store.change { $0.show() }
        } label: {
          Text(
            "Show everyone the answer", tableName: "Teacher",
            comment: "[button] Puts the right answer on the class's big screen.")
        }
        .buttonStyle(.mainAction)
      }
    }
    .presentsSheet(item: $counting) { one in
      CountSheet(title: title(of: one), count: run.current.hands[one.id], most: one.most) { count in
        store.change { $0.countHands(one.id, count) }
      }
    }
  }

  private var finish: Text {
    Text("Finish", tableName: "Teacher", comment: "[finish-button] Ends the questions.")
  }

  private func title(of one: Counting) -> Text {
    run.isRace
      ? Text("How many at table \(one.id + 1) got it?", tableName: "Teacher")
      : Text(
        "How many hands for \(letter(of: one.id))?", tableName: "Teacher",
        comment: "The variable is a choice's letter, such as B.")
  }
}

/// How many hands, in one tap: every number the room can have is there to press.
private struct CountSheet: View {
  @Environment(\.dismiss) private var dismiss

  @ScaledMetric(relativeTo: .largeTitle) private var width = 56.0

  let title: Text
  let count: Int?
  let most: Int
  let pick: (Int) -> Void

  var body: some View {
    DetailsSheet(title: title) {
      LazyVGrid(columns: [GridItem(.adaptive(minimum: width), spacing: 8)], spacing: 8) {
        ForEach(0...most, id: \.self) { number in
          Button {
            pick(number)
            dismiss()
          } label: {
            Text(number, format: .number)
          }
          .buttonStyle(number == count ? .mainAction : .outline)
        }
      }
      .buttonSizing(.flexible)
      .controlSize(.large)
      .listBlock()
    }
  }
}

/// One question on the teacher's phone, in the words to write on a board or read out. `bars` are what
/// the room said, once the answer is shown, and `hands` where they're counted before that.
private struct QuestionInRoom: View {
  let question: RoomQuestion
  let isShown: Bool
  let bars: [Int]?
  let hands: [Int: Int]?
  let count: (Int) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      if question.context != nil || question.picture != nil || question.visual != nil {
        ItemSupportView(
          context: question.context,
          image: question.picture.map {
            PracticeImage(alt: $0.alt, height: $0.height, url: $0.url, width: $0.width)
          }, visual: question.visual)
      }

      LessonQuestionText(text: question.question)

      VStack(spacing: 8) {
        ForEach(question.choiceWords.enumerated(), id: \.offset) { index, words in
          choice(index, words, isRight: isShown && index == question.right)
        }
      }

      if isShown, let reason = question.reason {
        LessonTextBlocks(reason)
          .typeStyle(.body)
          .foregroundStyle(.mutedForeground)
      }
    }
  }

  private func choice(_ index: Int, _ words: String, isRight: Bool) -> some View {
    let shape = RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
    // Once the answer is shown, the others step back from it.
    let isQuiet = isShown && !isRight

    return VStack(alignment: .leading, spacing: 8) {
      HStack(spacing: 16) {
        Text(verbatim: letter(of: index)).foregroundStyle(.mutedForeground)
        LessonTextBlocks(words).frame(maxWidth: .infinity, alignment: .leading)
        if let hands {
          CountButton(
            label: Text(
              "How many hands for \(letter(of: index))?", tableName: "Teacher",
              comment: "The variable is a choice's letter, such as B."), count: hands[index] ?? 0
          ) { count(index) }
        }
      }
      .typeStyle(.answerOption)
      .foregroundStyle(isQuiet ? .mutedForeground : Color(.foreground))
      .frame(minHeight: 36)

      if let bars { CountBar(count: bars[index], most: bars.max() ?? 0, isRight: isRight) }
    }
    .padding(.horizontal, 16)
    .padding(.vertical, 12)
    .background(
      isRight ? Color.success.opacity(0.12) : .muted.opacity(isQuiet ? 0.5 : 0.7), in: shape
    )
    .overlay { if isRight { shape.strokeBorder(.success, lineWidth: 2) } }
    .accessibilityElement(children: hands == nil ? .combine : .contain)
    .accessibilityValue(
      isRight
        ? Text("Right", tableName: "Teacher", comment: "[button] A student's answer is right.")
        : Text(verbatim: ""))
  }
}

/// Where hands are counted: a hand until there's a number.
struct CountButton: View {
  let label: Text
  let count: Int
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      HStack(spacing: 6) {
        Image(systemName: "hand.raised")
        Text(count, format: .number).monospacedDigit()
      }
    }
    .buttonStyle(.outline)
    .accessibilityLabel(label)
    .accessibilityValue(Text(count, format: .number))
  }
}

/// How many chose one, against the choice most chose.
struct CountBar: View {
  let count: Int
  let most: Int
  let isRight: Bool

  var body: some View {
    HStack(spacing: 12) {
      Meter(
        value: Double(count), total: Double(max(most, 1)),
        fill: isRight ? .success : Color(.foreground).opacity(0.45)
      )
      .accessibilityHidden(true)
      Text(count, format: .number)
        .typeStyle(.data)
        .frame(minWidth: 24, alignment: .trailing)
    }
  }
}
