import SwiftUI

/// A screen for a child who doesn't read yet (main's `HeardStepView`): one picture, a button to hear
/// it again and the answers to touch. It speaks as it opens, names what's touched and says why after
/// the check. The words are always there for VoiceOver, and shown when nobody can listen.
struct HeardStepView: View {
  @Environment(\.lessonAudio) private var audio
  @Environment(LessonPromptAudio.self) private var prompt
  @Environment(\.isPaneSplit) private var isPaneSplit
  @Environment(\.lessonScreenHeight) private var screenHeight
  @Environment(\.lessonPageHeight) private var pageHeight

  let step: LessonStep
  let context: LessonStepContext
  let isFixing: Bool
  let isReviewing: Bool
  let part: LessonStepPart
  @Binding var cantListen: Bool

  /// A phone on its side has no height for more.
  private var isShort: Bool { screenHeight < PaneSpace.shortWindowHeight }
  private var earSize: CGFloat { isShort ? 48 : 80 }

  /// The sound of a verdict comes first, and what it means after it.
  private static let afterVerdict = Duration.milliseconds(550)

  var body: some View {
    switch part {
    case .screen:
      if let picture = HeardPicture(step.image, .screen) {
        HeardPictureView(
          picture: picture, maxHeight: pictureHeight, things: step.voice?.count ?? [],
          cantListen: cantListen)
      }
    case .turn: turn
    }
  }

  private var turn: some View {
    VStack(spacing: isShort ? 8 : 20) {
      if let words = step.heard?.words {
        Text(verbatim: words)
          .typeStyle(.heroTitle)
          .multilineTextAlignment(.center)
      }

      if showsWords {
        LessonRichText(says)
          .typeStyle(.lessonText)
          .multilineTextAlignment(.center)
          .accessibilityAddTraits(.isHeader)
      } else {
        Color.clear
          .frame(width: 1, height: 1)
          .accessibilityElement()
          .accessibilityLabel(Text(verbatim: LessonRichText.spoken(says)))
          .accessibilityAddTraits(.isHeader)
      }

      if !cantListen { ear }

      if let check {
        HStack(alignment: .top, spacing: 12) {
          ForEach(Array(check.options.enumerated()), id: \.element.id) { index, option in
            HeardAnswer(
              option: option, picture: HeardPicture(step.optionPictures[option.id], .option),
              isPicked: option.id == pickedId, result: result(option), showsName: showsWords,
              maxHeight: isShort ? 112 : 208
            ) {
              pick(option.id)
            }
            .disabled(context.isLocked || context.waitsForPicture)
            .modifier(PickKey(index: index))
            .practiceFocus(index == 0 ? .answer : nil)
          }
        }
        // Room for the verdict on a card's edge.
        .padding(.top, HeardAnswer.badge / 2)
        .id(ActivityStepView.answerId)
      }
    }
    .frame(maxWidth: .infinity)
    .lessonAnswerOption(context.isLocked ? nil : cantListen ? .listen : .stopListening) {
      cantListen.toggle()
    }
    .task(id: reasonURL) {
      guard let reasonURL, !cantListen,
        (try? await Task.sleep(for: Self.afterVerdict)) != nil
      else { return }

      prompt.follow(with: reasonURL, audio: audio)
    }
  }

  private var ear: some View {
    Button(action: hearAgain) {
      Image(systemName: "speaker.wave.2.fill")
        .resizable()
        .scaledToFit()
        .frame(width: earSize * 0.45)
        .foregroundStyle(isSpeaking ? Color.successText : Color(.foreground))
        .frame(width: earSize, height: earSize)
        .background(isSpeaking ? Color.success.opacity(0.1) : .muted, in: .circle)
        .contentShape(.circle)
    }
    .buttonStyle(.plain)
    .shortcut(.audio, perform: hearAgain)
    .accessibilityLabel(
      Text(
        "Listen again", tableName: "Player",
        comment: "Hint on the first miss while arranging words by ear"))
  }

  private func hearAgain() {
    prompt.counted.startOver()
    if let url = reasonURL ?? step.voice?.audioUrl { prompt.say(url, audio: audio) }
  }

  private func pick(_ id: String) {
    context.select(.check(optionId: id))

    if !cantListen, let url = step.voice?.options?[id]?.audioUrl { prompt.say(url, audio: audio) }
  }

  private var check: CheckContent? {
    if case .check(let check) = step.content { check } else { nil }
  }

  private var asked: String {
    switch step.content {
    case .check(let check): check.question
    case .explanation(let explanation): explanation.text
    default: ""
    }
  }

  private var pickedId: String? {
    if case .check(let id) = context.answer { id } else { nil }
  }

  /// What was picked, once it's checked.
  private var judged: CheckContent.Option? {
    guard context.result != nil else { return nil }
    return check?.options.first { $0.id == pickedId }
  }

  /// A screen answered before it opened is heard from its question.
  private var reasonURL: URL? {
    guard !isReviewing, let judged else { return nil }
    return step.voice?.options?[judged.id]?.reasonAudioUrl
  }

  /// Read instead of heard, what a verdict means takes the question's place, as it does in the voice.
  private var says: String {
    showsWords ? judged?.reason ?? asked : asked
  }

  private var showsWords: Bool {
    guard step.voice?.audioUrl != nil else { return true }
    return cantListen || prompt.failed != nil
  }

  private var isSpeaking: Bool { prompt.playing != nil }

  /// The right answer of a first miss stays a secret while it's fixed.
  private func result(_ option: CheckContent.Option) -> AnswerOptionResult? {
    guard context.result != nil else { return nil }
    if option.isCorrect { return isFixing ? nil : .right }
    return option.id == pickedId ? .wrong : nil
  }

  private var pictureHeight: CGFloat {
    if isPaneSplit { return pageHeight * 0.8 }
    // The picture gives up height first, so its answers are never under the bar.
    return check == nil
      ? min(screenHeight * 0.52, 416) : min(max(screenHeight - 640, 112), 256)
  }
}

/// Nothing lies over its picture, whose every part may count: the pick is its edge, and the verdict
/// sits on it.
private struct HeardAnswer: View {
  static let badge: CGFloat = 32

  let option: CheckContent.Option
  let picture: HeardPicture?
  let isPicked: Bool
  let result: AnswerOptionResult?
  let showsName: Bool
  let maxHeight: CGFloat
  let pick: () -> Void

  var body: some View {
    Button(action: pick) {
      VStack(spacing: 4) {
        if let picture {
          HeardPictureView(
            picture: picture, maxHeight: maxHeight, cornerRadius: Radius.sm,
            word: showsName ? nil : option.text
          )
          .accessibilityHidden(true)
        }

        if showsName || picture == nil {
          LessonRichText(option.text)
            .typeStyle(.reading)
            .multilineTextAlignment(.center)
        }
      }
      .padding(6)
      .frame(maxWidth: .infinity)
      .overlay {
        RoundedRectangle(cornerRadius: Radius.xl, style: .continuous)
          .strokeBorder(
            isPicked ? Color(.foreground) : Color(.input), lineWidth: isPicked ? 3 : 1)
      }
      .overlay(alignment: .top) {
        if let mark {
          Image(systemName: mark.symbol)
            .resizable()
            .scaledToFit()
            .fontWeight(.bold)
            .foregroundStyle(Color(.background))
            .padding(Self.badge * 0.28)
            .frame(width: Self.badge, height: Self.badge)
            .background(mark.color, in: .circle)
            .padding(2)
            .background(Color(.background), in: .circle)
            .offset(y: -Self.badge / 2 - 2)
            .accessibilityHidden(true)
        }
      }
      .contentShape(.rect(cornerRadius: Radius.xl, style: .continuous))
    }
    .buttonStyle(HeardAnswerStyle())
    .accessibilityLabel(Text(verbatim: LessonRichText.spoken(option.text)))
    .accessibilityAddTraits(isPicked ? .isSelected : [])
    .accessibilityValue(verdict)
  }

  private var mark: (symbol: String, color: Color)? {
    switch result {
    case .right: ("checkmark", .success)
    case .wrong: ("xmark", .destructive)
    default: nil
    }
  }

  private var verdict: Text {
    switch result {
    case .right: Text("Correct answer", tableName: "Player")
    case .wrong: Text("Your answer", tableName: "Player")
    default: Text(verbatim: "")
    }
  }
}

/// A plain button fades once it's locked, and a checked answer is what a child looks at.
private struct HeardAnswerStyle: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label.opacity(configuration.isPressed ? 0.7 : 1)
  }
}

/// Held in memory from the lesson's start, no larger than it's shown, so it's there without a signal.
struct HeardPicture: Hashable {
  enum Place: Int {
    case screen = 1300
    case option = 640
  }

  let url: URL
  let alt: String?
  let aspectRatio: CGFloat
  let maxPixelSize: Int

  init?(_ image: LessonStepImage?, _ place: Place) {
    guard let image, let url = URL(string: image.url) else { return nil }
    self.url = url
    alt = image.alt
    maxPixelSize = place.rawValue
    let drawn =
      place == .screen
      ? LessonPicturePlaceholder.screenAspectRatio : LessonPicturePlaceholder.optionAspectRatio
    aspectRatio =
      image.width.flatMap { width in image.height.map { CGFloat(width) / CGFloat(max($0, 1)) } }
      ?? drawn
  }

  static func all(of step: LessonStep) -> [HeardPicture] {
    [HeardPicture(step.image, .screen)].compactMap(\.self)
      + step.optionPictures.values.compactMap { HeardPicture($0, .option) }
  }
}

extension ImageLoader {
  @discardableResult
  func keep(_ picture: HeardPicture) async -> UIImage? {
    await image(for: picture.url, token: token(), maxPixelSize: picture.maxPixelSize)
  }

  func kept(_ picture: HeardPicture) -> UIImage? {
    cachedImage(for: picture.url, token: token(), maxPixelSize: picture.maxPixelSize)
  }
}

/// A child can't ask for a picture that didn't come, so it's asked for again by itself. Until it's
/// here, an answer says in its place what the voice calls it.
private struct HeardPictureView: View {
  private static let tryAgain = Duration.seconds(4)

  @Environment(\.imageLoader) private var images
  @State private var loaded: UIImage?
  @State private var isMissing = false

  let picture: HeardPicture
  let maxHeight: CGFloat
  var cornerRadius = Radius.xl
  var word: String?
  /// To count with a finger, once the picture they're on is here.
  var things: [StepVoice.Counted] = []
  var cantListen = false

  var body: some View {
    let image = loaded ?? images?.kept(picture)

    Group {
      if let image {
        Image(uiImage: image).resizable().scaledToFit()
      } else {
        LessonPicturePlaceholder(
          alt: isMissing ? word.map(LessonRichText.spoken) : nil, isDrawing: false)
      }
    }
    .pictureFrame(
      aspectRatio: picture.aspectRatio, maxHeight: maxHeight, cornerRadius: cornerRadius
    )
    .accessibilityElement()
    .accessibilityLabel(Text(verbatim: picture.alt ?? ""))
    .accessibilityAddTraits(.isImage)
    .overlay {
      if image != nil, !things.isEmpty {
        CountedThings(things: things, cantListen: cantListen)
          .aspectRatio(picture.aspectRatio, contentMode: .fit)
      }
    }
    .task(id: picture) {
      loaded = await images?.keep(picture)

      while loaded == nil {
        isMissing = true
        guard (try? await Task.sleep(for: Self.tryAgain)) != nil else { return }
        loaded = await images?.keep(picture)
      }
    }
  }
}
