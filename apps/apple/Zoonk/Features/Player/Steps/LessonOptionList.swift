import SwiftUI

struct LessonOption: Identifiable {
  let id: String
  let text: String
  var detail: RichInline?
  var isCorrect: Bool?
  /// A picture option's description, shown with its text until its picture is drawn.
  var pictureAlt: String?
  var picture: LessonStepImage?
}

/// An option its screen may draw a picture for.
protocol PictureOption {
  var id: String { get }
  var isCorrect: Bool { get }
  var text: String { get }
  var picture: LessonOptionPicture? { get }
}

extension HookContent.Option: PictureOption {}
extension CheckContent.Option: PictureOption {}

extension LessonStep {
  /// Its options, each with the picture drawn for it.
  func listed(_ options: [some PictureOption]) -> [LessonOption] {
    options.map {
      LessonOption(
        id: $0.id, text: $0.text, isCorrect: $0.isCorrect, pictureAlt: $0.picture?.alt,
        picture: optionPictures[$0.id])
    }
  }
}

struct VisibleRightAnswer: PreferenceKey {
  static let defaultValue: String? = nil
  static func reduce(value: inout String?, nextValue: () -> String?) {
    value = value ?? nextValue()
  }
}

struct LessonOptionList: View {
  @State private var visibleRightId: String?

  @Environment(\.lessonScreenHeight) private var screenHeight
  @Environment(\.hasHardwareKeyboard) private var hasKeyboard

  let options: [LessonOption]
  let selectedId: String?
  let isChecked: Bool
  var pickedCorrect: Bool?
  let isLocked: Bool
  var takesNumberKeys = true
  /// A pick that wasn't it: it's marked, and every option stays open.
  var missedId: String?
  /// A guess is never wrong: a missed pick says "Your guess".
  var isGuess = false
  /// Picture options are still being drawn: a missing picture shows its placeholder.
  var picturesPending = false
  let select: (String) -> Void

  /// Past this text size a corner mark would cover too much of its picture.
  private static let cornerMarkSize = DynamicTypeSize.xxLarge
  private static let pictureSpacing: CGFloat = 12
  /// What a name on its picture gives up of its column: the option's padding, the name's inset on
  /// the picture and its own padding, on both sides.
  private static let nameInsets: CGFloat = 2 * (8 + 4 + 6)

  @State private var gridWidth: CGFloat = 0
  @State private var widestWord: CGFloat = 0

  private var isPictureGrid: Bool {
    options.contains { $0.pictureAlt != nil }
  }

  private var shown: [(marker: Int, option: LessonOption)] {
    options.enumerated().map { index, option in (index + 1, option) }
  }

  var body: some View {
    if isPictureGrid {
      LazyVGrid(
        columns: Array(
          repeating: GridItem(.flexible(), spacing: Self.pictureSpacing), count: pictureColumns),
        spacing: Self.pictureSpacing
      ) {
        pictureButtons
      }
      .onGeometryChange(for: CGFloat.self, of: \.size.width) { gridWidth = $0 }
      .background { nameWords }
    } else {
      VStack(spacing: 8) {
        ForEach(shown, id: \.option.id) { marker, option in
          AnswerOption(
            marker: takesNumberKeys ? marker : nil, isPicked: option.id == selectedId,
            result: result(option),
            isGuessed: isGuess, isLocked: isLocked || isChecked,
            text: LessonRichText.typeset(option.text), detail: option.detail
          ) {
            select(option.id)
          }
          .practiceFocus(marker == 1 ? .answer : nil)
          .onScrollVisibilityChange(threshold: 0.99) { visible in
            if option.isCorrect == true { visibleRightId = visible ? option.id : nil }
          }
          .preference(
            key: VisibleRightAnswer.self,
            value: isChecked && visibleRightId == option.id && option.isCorrect == true
              ? option.text : nil)
        }
      }
    }
  }

  /// Two columns, as on main, so the pictures stay side by side to compare; one when the text size
  /// leaves a name's longest word no room in a column. Decided from the names before the check
  /// shows them, so the check never moves an option.
  private var pictureColumns: Int {
    let column = (gridWidth - Self.pictureSpacing) / 2
    return gridWidth > 0 && widestWord > column - Self.nameInsets ? 1 : 2
  }

  /// Every word of the names as the check sets them, each with its verdict mark, measured unseen.
  private var nameWords: some View {
    let words = Set(
      options.flatMap {
        String(LessonRichText.typeset($0.text).text.characters).split(
          whereSeparator: \.isWhitespace
        )
        .map(String.init)
      })

    return VStack(spacing: 0) {
      ForEach(words.sorted(), id: \.self) { word in
        HStack(spacing: 4) {
          Text(verbatim: word)
          Image(systemName: "xmark")
        }
        .fixedSize()
      }
    }
    .typeStyle(.note.weight(.medium))
    .hidden()
    .onGeometryChange(for: CGFloat.self, of: \.size.width) { widestWord = $0 }
    .accessibilityHidden(true)
  }

  private var pictureButtons: some View {
    ForEach(shown, id: \.option.id) { marker, option in
      Button {
        select(option.id)
      } label: {
        pictureLabel(option)
          .overlay(alignment: .topLeading) {
            if hasKeyboard {
              Group {
                if let result = result(option) {
                  VerdictMark(result: result)
                    .foregroundStyle(Color(.foreground))
                    .frame(minHeight: 20)
                    .padding(2)
                    .background(.boxBackground, in: .circle)
                } else {
                  KeyMarker(number: marker)
                    .background(
                      .boxBackground, in: .rect(cornerRadius: Radius.sm, style: .continuous)
                    )
                    .opacity(isLocked || isChecked ? 0 : 1)
                }
              }
              .padding(4)
              .dynamicTypeSize(...Self.cornerMarkSize)
            }
          }
          .overlay(alignment: .topTrailing) {
            ChoiceMark(kind: .one, isPicked: option.id == selectedId)
              .padding(4)
              .background(.boxBackground, in: .circle)
              .padding(4)
              .dynamicTypeSize(...Self.cornerMarkSize)
          }
      }
      .buttonStyle(LessonOptionStyle(mark: mark(option), holdsPicture: true))
      .disabled(isLocked || isChecked)
      .modifier(PickKey(index: marker - 1))
      .accessibilityAddTraits(option.id == selectedId ? .isSelected : [])
      .modifier(PictureOptionLabel(option: option, isChecked: isChecked))
      .accessibilityValue(verdictValue(option))
      .practiceFocus(marker == 1 ? .answer : nil)
    }
  }

  private func pictureLabel(_ option: LessonOption) -> some View {
    Group {
      if let picture = option.picture {
        LessonPictureView(
          image: picture, alt: option.pictureAlt, isPending: false, asks: true,
          drawnAspectRatio: LessonPicturePlaceholder.optionAspectRatio,
          cornerRadius: LessonOptionStyle.pictureRadius)
      } else if picturesPending {
        LessonPicturePlaceholder(alt: option.pictureAlt)
          .pictureFrame(
            aspectRatio: LessonPicturePlaceholder.optionAspectRatio,
            maxHeight: LessonPictureFrame.question.maxHeight(screen: screenHeight),
            cornerRadius: LessonOptionStyle.pictureRadius)
      } else {
        MissingPictureDescription(
          alt: option.pictureAlt,
          minHeight: LessonPictureFrame.question.maxHeight(screen: screenHeight))
      }

    }
    // Its name would give the answer away, so it shows once the answer is checked, as on main. It
    // lands on the picture it names, so a check changes no option's size.
    .overlay(alignment: .bottom) {
      if isChecked {
        HStack(alignment: .firstTextBaseline, spacing: 4) {
          LessonRichText(option.text)
            .multilineTextAlignment(.center)
          verdictSymbol(option)
        }
        .typeStyle(.note.weight(.medium))
        .padding(.horizontal, 6)
        .padding(.vertical, 4)
        .frame(maxWidth: .infinity)
        .background(
          Color(.background).opacity(0.9), in: .rect(cornerRadius: Radius.sm, style: .continuous)
        )
        .padding(4)
      }
    }
  }

  /// Decorative: the option's value says the verdict. A checkmark inside a button would also make
  /// VoiceOver call the right option "selected".
  @ViewBuilder
  private func verdictSymbol(_ option: LessonOption) -> some View {
    if let symbol = mark(option).symbol {
      Image(systemName: symbol)
        .accessibilityHidden(true)
    }
  }

  private func verdictValue(_ option: LessonOption) -> Text {
    switch mark(option) {
    case .right:
      Text("Correct answer", tableName: "Player")
    case .wrong:
      Text(
        "Your answer", tableName: "Player")
    default:
      Text(verbatim: "")
    }
  }

  /// Main's `getOptionResult`.
  private func result(_ option: LessonOption) -> AnswerOptionResult? {
    guard isChecked else {
      return option.id == missedId ? .wrong : nil
    }

    let picked = option.id == selectedId
    if picked
      ? (pickedCorrect ?? option.isCorrect == true)
      : (pickedCorrect != true && option.isCorrect == true)
    {
      return .right
    }

    guard picked else {
      return nil
    }

    return isGuess ? .guess : .wrong
  }

  private func mark(_ option: LessonOption) -> LessonOptionStyle.Mark {
    switch result(option) {
    case .right: .right
    case .wrong: .wrong
    case .guess: .guess
    case nil: option.id == selectedId ? .selected : .plain
    }
  }
}

/// Main's description of an option picture that never came: its words in ink on a quiet fill,
/// with room above and below them that keeps them clear of the corner key and pick mark. It's as
/// square as the picture would be, up to the picture's height, and grows with its words.
private struct MissingPictureDescription: View {
  let alt: String?
  let minHeight: CGFloat

  var body: some View {
    ZStack {
      Color.clear
        .aspectRatio(LessonPicturePlaceholder.optionAspectRatio, contentMode: .fit)
        .frame(maxHeight: minHeight)

      if let alt {
        Text(alt)
          .typeStyle(.body)
          .foregroundStyle(Color(.foreground))
          .multilineTextAlignment(.center)
          .padding(.horizontal, 8)
          .padding(.vertical, 32)
      }
    }
    .frame(maxWidth: .infinity)
    .background(
      Color.muted.opacity(0.5),
      in: .rect(cornerRadius: LessonOptionStyle.pictureRadius, style: .continuous))
  }
}

/// Before the check VoiceOver hears what a picture option shows, not its name.
private struct PictureOptionLabel: ViewModifier {
  let option: LessonOption
  let isChecked: Bool

  func body(content: Content) -> some View {
    let spoken = LessonRichText.spoken(option.text)
    content.accessibilityLabel(
      Text(verbatim: isChecked ? spoken : option.pictureAlt ?? spoken))
  }
}

struct LessonOptionStyle: ButtonStyle {
  enum Mark {
    case plain, selected, guess, right, wrong

    var symbol: String? {
      switch self {
      case .right: "checkmark"
      case .wrong: "xmark"
      default: nil
      }
    }
  }

  let mark: Mark
  /// Main's picture card: 8pt round its picture, whose corners nest in the card's.
  var holdsPicture = false

  static let pictureRadius = Radius.sm

  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .typeStyle(.button)
      .foregroundStyle(foreground)
      .multilineTextAlignment(.leading)
      .frame(maxWidth: .infinity, alignment: .leading)
      .padding(.horizontal, holdsPicture ? 8 : 14)
      .padding(.vertical, holdsPicture ? 8 : 12)
      .answerSurface(tone, cornerRadius: Radius.xl, isPressed: configuration.isPressed)
  }

  private var foreground: Color {
    switch mark {
    case .right: .successText
    case .wrong: .destructiveText
    default: Color(.foreground)
    }
  }

  private var tone: AnswerTone {
    switch mark {
    case .selected: .picked
    case .guess: .guess
    case .right: .right
    case .wrong: .wrong
    case .plain: .idle
    }
  }
}

struct LessonWordTile: View {
  let word: String
  var romanization: String?
  let isUsed: Bool
  let isLocked: Bool
  let action: () -> Void

  var body: some View {
    Button(action: action) {
      LessonWordLabel(word: word, romanization: romanization)
    }
    .wordChip()
    .disabled(isUsed || isLocked)
    .opacity(isUsed ? 0 : 1)
    .background(isUsed ? Color.muted : .clear, in: .rect(cornerRadius: Radius.lg))
    .accessibilityHidden(isUsed)
  }
}

/// A word to place or placed, as main's `WORD_CHIP_CLASS` draws it: at least 44 points each way.
struct LessonWordLabel: View {
  static let padding: CGFloat = 12

  let word: String
  let romanization: String?

  var body: some View {
    VStack(spacing: 0) {
      Text(word)
      if let romanization {
        Text(romanization)
          .typeStyle(.meta)
          .foregroundStyle(.mutedForeground)
      }
    }
    .frame(minWidth: 44 - 2 * Self.padding)
  }
}

extension View {
  /// A word tile's button: main's chip is a large button's height with a tighter side padding.
  func wordChip() -> some View {
    buttonStyle(.outline.tight).controlSize(.large)
  }

  /// A word tile drawn outside a button, such as a checked one: the chip's words, padding and
  /// height, so a placed word keeps its size, and the words after it their places, at the check.
  func wordChipFace() -> some View {
    modifier(WordChipFace())
  }
}

private struct WordChipFace: ViewModifier {
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize

  func body(content: Content) -> some View {
    content
      .typeStyle(ZoonkButtonStyle.typeStyle(.large))
      .wholeButtonLabel()
      .multilineTextAlignment(.center)
      .padding(.horizontal, LessonWordLabel.padding)
      .padding(.vertical, ZoonkButtonStyle.verticalPadding)
      .frame(minHeight: ZoonkButtonStyle.minHeight(.large, at: dynamicTypeSize))
  }
}
