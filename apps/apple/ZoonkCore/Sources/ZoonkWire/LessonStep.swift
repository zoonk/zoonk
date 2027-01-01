import Foundation

/// Replaces the generated `PlayableLibraryStep` (`typeOverrides` in `openapi-generator-config.yaml`).
public struct LessonStep: Codable, Hashable, Sendable, Identifiable {
  public let id: String
  public let position: Int
  public let skillId: String?
  public let citation: LessonCitation?
  public let image: LessonStepImage?
  public let imagePending: Bool
  public let picture: LessonStepPicture?
  /// By option id.
  public let optionPictures: [String: LessonStepImage]
  /// Epoch milliseconds.
  public let pictureWaitStartedAt: Int?
  public let marks: StepMarks?
  /// A screen that's heard: its recorded voice.
  public let voice: StepVoice?
  public let content: LessonStepContent

  public var kind: LessonStepKind { content.kind }

  private enum CodingKeys: String, CodingKey {
    case baseMap, citation, codeLanguage, content, exercise, fromMemory, id, image, imagePending,
      kind, listening, marks
    case offersSolution, optionPictures, picture, pictureWaitStartedAt, position,
      roundedAnswer, score
    case skillId, voice, wordHints
  }

  public init(
    id: String,
    position: Int,
    skillId: String? = nil,
    citation: LessonCitation? = nil,
    image: LessonStepImage? = nil,
    imagePending: Bool = false,
    picture: LessonStepPicture? = nil,
    optionPictures: [String: LessonStepImage] = [:],
    pictureWaitStartedAt: Int? = nil,
    marks: StepMarks? = nil,
    voice: StepVoice? = nil,
    content: LessonStepContent
  ) {
    self.id = id
    self.position = position
    self.skillId = skillId
    self.citation = citation
    self.image = image
    self.imagePending = imagePending
    self.picture = picture
    self.optionPictures = optionPictures
    self.pictureWaitStartedAt = pictureWaitStartedAt
    self.marks = marks
    self.voice = voice
    self.content = content
  }

  /// A screen whose kind or content this build can't read, such as a value added to a kind it
  /// knows, keeps its place as one it can't play, so the rest of the response still plays.
  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    let id = try container.decode(String.self, forKey: .id)
    let position = try container.decode(Int.self, forKey: .position)

    do {
      self = try LessonStep(id: id, position: position, in: container)
    } catch is DecodingError, is UnsupportedAPIEnum {
      let skillId = (try? container.decodeIfPresent(String.self, forKey: .skillId)) ?? nil
      self = LessonStep(id: id, position: position, skillId: skillId, content: .unsupported)
    }
  }

  private init(id: String, position: Int, in container: KeyedDecodingContainer<CodingKeys>) throws {
    self.id = id
    self.position = position
    skillId = try container.decodeIfPresent(String.self, forKey: .skillId)
    citation = try container.decodeIfKnown(LessonCitation.self, forKey: .citation)
    image = try container.decodeIfPresent(LessonStepImage.self, forKey: .image)
    imagePending = try container.decodeIfPresent(Bool.self, forKey: .imagePending) ?? false
    picture = try container.decodeIfPresent(LessonStepPicture.self, forKey: .picture)
    optionPictures =
      try container.decodeIfPresent([String: LessonStepImage].self, forKey: .optionPictures) ?? [:]
    pictureWaitStartedAt = try container.decodeIfPresent(Int.self, forKey: .pictureWaitStartedAt)
    marks = try container.decodeIfPresent(StepMarks.self, forKey: .marks)
    voice = try container.decodeIfPresent(StepVoice.self, forKey: .voice)

    let kind = try container.decode(String.self, forKey: .kind)

    switch kind {
    case "hook":
      var hook = try container.decode(HookContent.self, forKey: .content)
      if hook.variant == .guess { try Self.requireReadable(hook.visual) }
      hook.visual = hook.visual.drawn
      content = .hook(hook)
    case "explanation":
      var explanation = try container.decode(ExplanationContent.self, forKey: .content)
      explanation.visual = explanation.visual.drawn
      explanation.explore?.baseMap = Self.baseMap(in: container)
      explanation.explore?.codeLanguage = Self.codeLanguage(in: container)
      explanation.explore?.score = try container.decodeIfKnown(PlayScore.self, forKey: .score)
      content = .explanation(explanation)
    case "workedExample":
      var example = try container.decode(WorkedExampleContent.self, forKey: .content)
      example.visual = example.visual.drawn
      content = .workedExample(example)
    case "check":
      let check = try container.decode(CheckContent.self, forKey: .content)
      try Self.requireReadable(check.visual)
      content = .check(check)
    case "typedAnswer":
      let typed = try container.decode(TypedAnswerContent.self, forKey: .content)
      try Self.requireReadable(typed.visual)
      content = .typedAnswer(typed)
    case "spokenAnswer":
      var spoken = try container.decode(SpokenAnswerContent.self, forKey: .content)
      spoken.fromMemory = try container.decodeIfPresent(
        SpokenAnswerContent.FromMemory.self, forKey: .fromMemory)
      content = .spokenAnswer(
        spoken,
        listening: try container.decodeIfKnown(LanguageExercise.self, forKey: .listening))
    case "activity":
      var activity = try container.decode(ActivityStepContent.self, forKey: .content)
      activity.offersSolution =
        try container.decodeIfPresent(Bool.self, forKey: .offersSolution) ?? false
      activity.roundedAnswer = try container.decodeIfPresent(
        ActivityRoundedAnswer.self, forKey: .roundedAnswer)
      activity.baseMap = Self.baseMap(in: container)
      activity.codeLanguage = Self.codeLanguage(in: container)
      activity.score = try container.decodeIfPresent(PlayScore.self, forKey: .score)
      content = .activity(activity)
    case "summary":
      content = .summary(try container.decode(SummaryContent.self, forKey: .content))
    case let kind where LessonStepKind(rawValue: kind)?.isLanguage == true:
      content = .language(
        try container.decode(LanguageExercise.self, forKey: .exercise),
        wordHints: try container.decodeIfPresent(WordHints.self, forKey: .wordHints))
    default:
      content = .unsupported
    }
  }

  /// A question about a visual this version can't draw can't be answered, while a screen that only
  /// explains goes on without it.
  private static func requireReadable(_ visual: LessonVisual?) throws {
    if visual == .unknown { throw UnsupportedAPIEnum() }
  }

  /// A map that doesn't decode shows as unavailable instead of failing the lesson.
  private static func baseMap(in container: KeyedDecodingContainer<CodingKeys>) -> ActivityBaseMap?
  {
    (try? container.decodeIfPresent(ActivityBaseMap.self, forKey: .baseMap)) ?? nil
  }

  /// The code runner and tracer work without it, from the step's language alone.
  private static func codeLanguage(in container: KeyedDecodingContainer<CodingKeys>)
    -> CodeLanguageDescriptor?
  {
    (try? container.decodeIfPresent(CodeLanguageDescriptor.self, forKey: .codeLanguage)) ?? nil
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(id, forKey: .id)
    try container.encode(position, forKey: .position)
    try container.encode(skillId, forKey: .skillId)
    try container.encode(kind.rawValue, forKey: .kind)

    if case .language(let exercise, let wordHints) = content {
      try container.encode(exercise, forKey: .exercise)
      try container.encode(wordHints, forKey: .wordHints)
      return
    }

    if case .unsupported = content {
      return
    }

    try container.encode(citation, forKey: .citation)
    try container.encode(image, forKey: .image)
    try container.encode(imagePending, forKey: .imagePending)
    try container.encode(picture, forKey: .picture)
    try container.encode(optionPictures, forKey: .optionPictures)
    try container.encodeIfPresent(pictureWaitStartedAt, forKey: .pictureWaitStartedAt)
    try container.encode(marks, forKey: .marks)

    switch content {
    case .hook(let value): try container.encode(value, forKey: .content)
    case .explanation(let value):
      try container.encode(value, forKey: .content)
      try container.encode(value.explore?.baseMap, forKey: .baseMap)
      try container.encodeIfPresent(value.explore?.codeLanguage, forKey: .codeLanguage)
      try container.encodeIfPresent(value.explore?.score, forKey: .score)
    case .workedExample(let value): try container.encode(value, forKey: .content)
    case .check(let value): try container.encode(value, forKey: .content)
    case .typedAnswer(let value): try container.encode(value, forKey: .content)
    case .spokenAnswer(let value, let listening):
      try container.encode(value, forKey: .content)
      try container.encodeIfPresent(value.fromMemory, forKey: .fromMemory)
      try container.encode(listening, forKey: .listening)
    case .activity(let value):
      try container.encode(value, forKey: .content)
      try container.encode(value.offersSolution, forKey: .offersSolution)
      try container.encode(value.roundedAnswer, forKey: .roundedAnswer)
      try container.encode(value.baseMap, forKey: .baseMap)
      try container.encodeIfPresent(value.codeLanguage, forKey: .codeLanguage)
      try container.encodeIfPresent(value.score, forKey: .score)
    case .summary(let value): try container.encode(value, forKey: .content)
    case .language, .unsupported: break
    }
  }
}

/// `underline` and `example` quote the marked text exactly: an explanation's `text` or a worked
/// example's `problem`. The underline has no markup inside; the example is whole sentences with
/// balanced markup.
public struct StepMarks: Codable, Hashable, Sendable {
  public let ideaIndex: Int?
  public let underline: String?
  public let example: String?
  public let icon: LessonIcon?

  public init(
    ideaIndex: Int? = nil, underline: String? = nil, example: String? = nil,
    icon: LessonIcon? = nil
  ) {
    self.ideaIndex = ideaIndex
    self.underline = underline
    self.example = example
    self.icon = icon
  }
}

/// A screen's own picture, drawn or not.
public struct LessonStepPicture: Codable, Hashable, Sendable {
  public let alt: String
  /// Only a picture the question is about holds its answers back while it's drawn.
  public let required: Bool
}

extension LessonStep {
  public func withPictures(from fresh: LessonStep) -> LessonStep {
    LessonStep(
      id: id, position: position, skillId: skillId, citation: citation,
      image: fresh.image ?? image, imagePending: fresh.imagePending,
      picture: picture,
      optionPictures: optionPictures.merging(fresh.optionPictures) { _, drawn in drawn },
      pictureWaitStartedAt: pictureWaitStartedAt, marks: marks, voice: voice,
      content: content)
  }

  /// The same screen as one this build can't play, keeping only its place in the lesson.
  public var unsupported: LessonStep {
    LessonStep(id: id, position: position, skillId: skillId, content: .unsupported)
  }

  public var withoutExplore: LessonStep {
    guard case .explanation(var explanation) = content else { return self }
    explanation.explore = nil
    // A tool to watch is the one left out, unless it's a rhythm, which is written beside the words.
    if case .tool(let tool) = explanation.drawn, tool.rhythm == nil { explanation.drawn = nil }
    return showing(.explanation(explanation))
  }

  public var withoutDrawn: LessonStep {
    var content = content

    switch content {
    case .hook(var hook):
      hook.drawn = nil
      content = .hook(hook)
    case .explanation(var explanation):
      explanation.drawn = nil
      content = .explanation(explanation)
    case .activity(var activity):
      activity.drawn = nil
      content = .activity(activity)
    default: return self
    }

    return showing(content)
  }

  /// The same screen with other content.
  private func showing(_ content: LessonStepContent) -> LessonStep {
    LessonStep(
      id: id, position: position, skillId: skillId, citation: citation, image: image,
      imagePending: imagePending, picture: picture, optionPictures: optionPictures,
      pictureWaitStartedAt: pictureWaitStartedAt, marks: marks, voice: voice,
      content: content)
  }

  public var withoutPendingPictures: LessonStep {
    LessonStep(
      id: id, position: position, skillId: skillId, citation: citation, image: image,
      imagePending: false, picture: picture, optionPictures: optionPictures,
      pictureWaitStartedAt: pictureWaitStartedAt, marks: marks, voice: voice,
      content: content)
  }

  public func isWaitingForPicture(openedAt: Date, now: Date = .now) -> Bool {
    guard imagePending else {
      return false
    }

    let start =
      pictureWaitStartedAt.map { Date(timeIntervalSince1970: Double($0) / 1000) } ?? openedAt
    return now.timeIntervalSince(start) < 5 * 60
  }
}

public enum LessonStepKind: String, Codable, Hashable, Sendable {
  case activity, alphabet, check, explanation, fillBlank, hook, listening
  case matchColumns, multipleChoice, reading, reply, spokenAnswer, summary, translation, typedAnswer
  case unsupported, vocabulary, workedExample

  /// Read from the step's `exercise` rather than its `content`.
  var isLanguage: Bool {
    switch self {
    case .alphabet, .fillBlank, .listening, .matchColumns, .multipleChoice, .reading, .reply,
      .translation,
      .vocabulary:
      true
    default:
      false
    }
  }
}

public enum LessonStepContent: Hashable, Sendable {
  case hook(HookContent)
  case explanation(ExplanationContent)
  case workedExample(WorkedExampleContent)
  case check(CheckContent)
  case typedAnswer(TypedAnswerContent)
  /// `listening` is the same sentence as a listening exercise, for "I can't talk now".
  case spokenAnswer(SpokenAnswerContent, listening: LanguageExercise?)
  case activity(ActivityStepContent)
  case summary(SummaryContent)
  case language(LanguageExercise, wordHints: WordHints?)
  /// A kind this build doesn't know yet, or a screen it can't play: the learner passes it, and the
  /// lesson finishes without it.
  case unsupported

  public var kind: LessonStepKind {
    switch self {
    case .hook: .hook
    case .explanation: .explanation
    case .workedExample: .workedExample
    case .check: .check
    case .typedAnswer: .typedAnswer
    case .spokenAnswer: .spokenAnswer
    case .activity: .activity
    case .summary: .summary
    case .language(let exercise, _): exercise.kind
    case .unsupported: .unsupported
    }
  }
}

public struct LessonStepImage: Codable, Hashable, Sendable {
  public let id: String
  public let url: String
  public let alt: String?
  public let width: Int?
  public let height: Int?
  /// The picture moving, without sound; `url` is always the still.
  public var clip: LessonClip?

  public init(
    id: String, url: String, alt: String? = nil, width: Int? = nil, height: Int? = nil,
    clip: LessonClip? = nil
  ) {
    self.id = id
    self.url = url
    self.alt = alt
    self.width = width
    self.height = height
    self.clip = clip
  }
}

public struct LessonClip: Codable, Hashable, Sendable {
  public let url: String
}

public enum LessonCitation: Codable, Hashable, Sendable {
  public enum Unit: String, Codable, Hashable, Sendable {
    case page, section, slide
  }

  case material(title: String, unit: Unit, page: Int?)
  case source(title: String, publisher: String?, url: String?, checkedAt: Date)
  case notInMaterial

  private enum CodingKeys: String, CodingKey {
    case checkedAt, kind, page, publisher, title, unit, url
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)

    switch try container.decode(String.self, forKey: .kind) {
    case "material":
      self = .material(
        title: try container.decode(String.self, forKey: .title),
        unit: try container.decode(Unit.self, forKey: .unit),
        page: try container.decodeIfPresent(Int.self, forKey: .page))
    case "source":
      self = .source(
        title: try container.decode(String.self, forKey: .title),
        publisher: try container.decodeIfPresent(String.self, forKey: .publisher),
        url: try container.decodeIfPresent(String.self, forKey: .url),
        checkedAt: try container.decode(Date.self, forKey: .checkedAt))
    case "notInMaterial":
      self = .notInMaterial
    default:
      throw UnsupportedAPIEnum()
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .material(let title, let unit, let page):
      try container.encode("material", forKey: .kind)
      try container.encode(title, forKey: .title)
      try container.encode(unit, forKey: .unit)
      try container.encode(page, forKey: .page)
    case .source(let title, let publisher, let url, let checkedAt):
      try container.encode("source", forKey: .kind)
      try container.encode(title, forKey: .title)
      try container.encode(publisher, forKey: .publisher)
      try container.encode(url, forKey: .url)
      try container.encode(checkedAt, forKey: .checkedAt)
    case .notInMaterial:
      try container.encode("notInMaterial", forKey: .kind)
    }
  }
}

public struct LessonBasis: Codable, Hashable, Sendable {
  public let position: Int
  public let quote: String
}

/// A kind this build doesn't know yet is `unknown` and draws nothing, so the rest of the response
/// still plays.
public enum LessonVisual: Codable, Hashable, Sendable {
  case chart(LessonChart)
  case map(LessonMapVisual)
  case plot(LessonPlot)
  case timeline(LessonTimeline)
  case unknown

  private enum CodingKeys: String, CodingKey {
    case kind
  }

  public init(from decoder: any Decoder) throws {
    let kind = try decoder.container(keyedBy: CodingKeys.self).decode(String.self, forKey: .kind)

    do {
      switch kind {
      case "chart": self = .chart(try LessonChart(from: decoder))
      case "map": self = .map(try LessonMapVisual(from: decoder))
      case "plot": self = .plot(try LessonPlot(from: decoder))
      case "timeline": self = .timeline(try LessonTimeline(from: decoder))
      default: self = .unknown
      }
    } catch is UnsupportedAPIEnum {
      // A kind it knows, drawn in a way it doesn't.
      self = .unknown
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)

    switch self {
    case .chart(let chart):
      try container.encode("chart", forKey: .kind)
      try chart.encode(to: encoder)
    case .map(let map):
      try container.encode("map", forKey: .kind)
      try map.encode(to: encoder)
    case .plot(let plot):
      try container.encode("plot", forKey: .kind)
      try plot.encode(to: encoder)
    case .timeline(let timeline):
      try container.encode("timeline", forKey: .kind)
      try timeline.encode(to: encoder)
    case .unknown:
      try container.encode("unknown", forKey: .kind)
    }
  }
}

extension LessonVisual? {
  /// Nothing in place of a visual this version can't draw.
  fileprivate var drawn: LessonVisual? { self == .unknown ? nil : self }
}

public struct LessonChart: Codable, Hashable, Sendable {
  public struct Series: Codable, Hashable, Sendable {
    public let name: String
    public let values: [Double]
  }

  public enum Style: String, Codable, Hashable, Sendable {
    case bar, line
  }

  public let chart: Style
  public let title: String
  public let categoryLabel: String
  public let valueLabel: String
  public let unit: String?
  public let axisStart: Double?
  public let categories: [String]
  public let series: [Series]
  public let source: String?
  public let sourceUrl: String?
  /// The learner's own file the numbers came from; its name comes only to them.
  public var fileId: String?
  public var fileName: String?
}

/// A thematic map: each region the lesson names, colored by its class. Ranges run low to high, each
/// holding values up to its `upTo`; categories keep the source's legend order.
public struct LessonMapVisual: Codable, Hashable, Sendable {
  public struct Region: Codable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let value: Double?

    public init(id: String, name: String, value: Double?) {
      self.id = id
      self.name = name
      self.value = value
    }
  }

  public struct MapClass: Codable, Hashable, Sendable {
    public let label: String
    public let upTo: Double?
    public let regions: [Region]

    public init(label: String, upTo: Double?, regions: [Region]) {
      self.label = label
      self.upTo = upTo
      self.regions = regions
    }
  }

  public enum Scale: String, Codable, Hashable, Sendable {
    case ranges, categories
  }

  public let title: String
  public let baseMapId: String
  public let scale: Scale
  public let unit: String?
  public let classes: [MapClass]
  public let source: String?
  public let sourceUrl: String?
  /// The learner's own file the numbers came from; its name comes only to them.
  public var fileId: String?
  public var fileName: String?

  public init(
    title: String, baseMapId: String, scale: Scale, unit: String?, classes: [MapClass],
    source: String?, sourceUrl: String? = nil
  ) {
    self.title = title
    self.baseMapId = baseMapId
    self.scale = scale
    self.unit = unit
    self.classes = classes
    self.source = source
    self.sourceUrl = sourceUrl
  }
}

public struct LessonPlot: Codable, Hashable, Sendable {
  public struct Point: Codable, Hashable, Sendable {
    public let x: Double
    public let y: Double
    public let label: String?
  }

  public enum Mark: String, Codable, Hashable, Sendable {
    case points, line, lineWithPoints
  }

  public struct Series: Codable, Hashable, Sendable {
    public let name: String
    public let mark: Mark
    public let points: [Point]
  }

  public struct Reference: Codable, Hashable, Sendable {
    public let label: String
    public let y: Double
  }

  public let title: String
  public let xLabel: String
  public let xUnit: String?
  public let yLabel: String
  public let yUnit: String?
  public let series: [Series]
  public let references: [Reference]
  public let source: String?
  public let sourceUrl: String?
  /// The learner's own file the numbers came from; its name comes only to them.
  public var fileId: String?
  public var fileName: String?
}

public struct LessonTimeline: Codable, Hashable, Sendable {
  public struct Event: Codable, Hashable, Sendable {
    public let date: String
    public let label: String
    public let detail: String?
  }

  public let title: String
  public let events: [Event]
}

public struct HookContent: Codable, Hashable, Sendable {
  public struct Option: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let isCorrect: Bool
    public let text: String
    /// The drawn picture comes in the step's `optionPictures`.
    public var picture: LessonOptionPicture?
  }

  public enum Variant: String, Codable, Hashable, Sendable {
    case guess, text
  }

  public let variant: Variant
  public let text: String?
  public let question: String?
  public let options: [Option]?
  public let reveal: String?
  public internal(set) var visual: LessonVisual?
  @IfKnown public package(set) var drawn: DrawnOpening?
}

public struct LessonOptionPicture: Codable, Hashable, Sendable {
  public let alt: String
  public let prompt: String
}

public struct ExplanationContent: Codable, Hashable, Sendable {
  public struct ExampleLineSlot: Codable, Hashable, Sendable {
    /// The everyday example every learner reads without one of their own; lessons written before it
    /// have none.
    public let line: String?
  }

  public let title: String?
  public let text: String
  public internal(set) var visual: LessonVisual?
  public internal(set) var explore: ActivityExploreContent?
  public let exampleLineSlot: ExampleLineSlot?
  /// Drawn in place of `text` when present.
  public let tip: GrammarTip?
  public let heard: HeardWriting?
  /// The part of its picture the screen shows; nil for all of it.
  public let frame: PictureArea?
  public let ring: PictureArea?
  public let compare: WaysToCompare?
  public let action: ProductAction?
  /// The company's own, over the screen's picture: all of it on a lesson's first screen, and the
  /// part where someone does this step on another.
  public let video: ProductVideo?
  @IfKnown public package(set) var drawn: DrawnExplanation?
}

/// A grammar tip's steps: each one point in the learner's language with a sentence in `language`.
public struct GrammarTip: Codable, Hashable, Sendable {
  public struct Part: Codable, Hashable, Sendable {
    public let text: String
    public let mark: Bool?
  }

  public struct Step: Codable, Hashable, Sendable {
    public let text: String
    public let parts: [Part]
    /// None when the learner reads the app in the language the tip teaches.
    public let translation: String?
    public let romanization: String?
    /// At most one step has a mistake.
    public let mistake: String?

    public var sentence: String {
      parts.map(\.text).joined()
    }
  }

  /// The BCP-47 code of the language its sentences are in.
  public let language: String
  public let steps: [Step]
}

public struct WorkedExampleContent: Codable, Hashable, Sendable {
  public struct Step: Codable, Hashable, Sendable {
    public let text: String
    public let math: String?
  }

  public let title: String?
  public let problem: String
  public let steps: [Step]
  public let result: String
  public internal(set) var visual: LessonVisual?
}

public struct CheckContent: Codable, Hashable, Sendable {
  public struct Option: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let isCorrect: Bool
    public let reason: String
    public let text: String
    /// The drawn picture comes in the step's `optionPictures`.
    public let picture: LessonOptionPicture?

    public init(
      id: String, isCorrect: Bool, reason: String, text: String,
      picture: LessonOptionPicture? = nil
    ) {
      self.id = id
      self.isCorrect = isCorrect
      self.reason = reason
      self.text = text
      self.picture = picture
    }
  }

  public let question: String
  public let context: String?
  public let options: [Option]
  public let basis: LessonBasis?
  public let visual: LessonVisual?
  public let heard: HeardWriting?

  public init(
    question: String, context: String? = nil, options: [Option], basis: LessonBasis? = nil,
    visual: LessonVisual? = nil, heard: HeardWriting? = nil
  ) {
    self.question = question
    self.context = context
    self.options = options
    self.basis = basis
    self.visual = visual
    self.heard = heard
  }
}

/// A screen for a child who doesn't read yet: the voice says its text, and this is the little it shows.
public struct HeardWriting: Codable, Hashable, Sendable {
  public let words: String?

  public init(words: String?) { self.words = words }
}

public struct StepVoice: Codable, Hashable, Sendable {
  public struct Option: Codable, Hashable, Sendable {
    public let audioUrl: URL?
    public let reasonAudioUrl: URL?

    public init(audioUrl: URL?, reasonAudioUrl: URL?) {
      self.audioUrl = audioUrl
      self.reasonAudioUrl = reasonAudioUrl
    }
  }

  /// The box one thing has to itself, as shares of the picture, and the number it's said as.
  public struct Counted: Codable, Hashable, Sendable {
    public let audioUrl: URL?
    public let text: String
    public let left: Double
    public let top: Double
    public let width: Double
    public let height: Double
  }

  public let audioUrl: URL?
  /// Things on the picture to count with a finger, in counting order.
  public let count: [Counted]?
  /// By option id.
  public let options: [String: Option]?

  public init(audioUrl: URL?, count: [Counted]?, options: [String: Option]?) {
    self.audioUrl = audioUrl
    self.count = count
    self.options = options
  }

  public var urls: [URL] {
    ([audioUrl] + (count ?? []).map(\.audioUrl)
      + (options ?? [:]).values.flatMap { [$0.audioUrl, $0.reasonAudioUrl] })
      .compactMap(\.self)
  }
}

public struct TypedAnswerContent: Codable, Hashable, Sendable {
  public let question: String
  public let context: String?
  public let acceptedAnswers: [String]?
  public let keyPoints: [String]
  public let sampleAnswer: String
  public let basis: LessonBasis?
  public let visual: LessonVisual?
}

public struct SpokenAnswerContent: Codable, Hashable, Sendable {
  /// The line's tiles, for a learner who can't say it now.
  public struct FromMemory: Codable, Hashable, Sendable {
    public let tiles: [LanguageExercise.WordOption]
  }

  private enum CodingKeys: String, CodingKey {
    case language, prompt, targetText, romanization, translation
  }

  /// The learner has met the whole line: it stays covered until they ask to see it.
  public var fromMemory: FromMemory?
  public let language: String
  public let prompt: String
  public let targetText: String
  public let romanization: String?
  public let translation: String?
}

public struct SummaryContent: Codable, Hashable, Sendable {
  public struct Idea: Codable, Hashable, Sendable {
    public let text: String
  }

  public let ideas: [Idea]
}

public struct WordHints: Codable, Hashable, Sendable {
  public let note: String?
  public let pronunciationTip: String?
}

/// `content` holds the fields of its kind; the other kinds read the sentence, the word and the
/// option lists around it.
public struct LanguageExercise: Codable, Hashable, Sendable {
  public struct Content: Codable, Hashable, Sendable {
    public struct Form: Codable, Hashable, Sendable {
      public let label: String
      public let symbol: String
    }

    public struct Pair: Codable, Hashable, Sendable {
      public let left: String
      public let right: String
    }

    public struct Option: Codable, Hashable, Sendable, Identifiable {
      public let id: String
      public let isCorrect: Bool
      public let text: String
      public let feedback: String
      /// How the text is read, for a learner who can't read its script yet.
      public let romanization: String?
    }

    public struct Picture: Codable, Hashable, Sendable {
      public let prompt: String
      public let url: String?
    }

    public struct Line: Codable, Hashable, Sendable {
      public enum Speaker: String, Codable, Sendable {
        case them, you
      }

      public let speaker: Speaker
      public let text: String
      public let translation: String?
      public let romanization: String?
    }

    // reply
    public let partner: String?
    public let thread: [Line]?
    public let cue: String?
    // alphabet
    public let symbol: String?
    public let readingAid: String?
    public let pronunciation: String?
    public let audioUrl: String?
    public let forms: [Form]?
    // fillBlank
    public let template: String?
    public let answers: [String]?
    public let distractors: [String]?
    public let feedback: String?
    public let romanizations: [String: String]?
    // matchColumns
    public let pairs: [Pair]?
    // multipleChoice
    public let context: String?
    public let image: Picture?
    public let options: [Option]?
    // fillBlank, matchColumns and multipleChoice
    public let question: String?
  }

  public struct WordOption: Codable, Hashable, Sendable {
    public let tileWord: String?
    public let word: String
    public let audioUrl: String?
    public let romanization: String?
    public let translation: String?
  }

  public struct ReadingPromptWord: Codable, Hashable, Sendable {
    /// A word of the prompt, or a phrase the lesson translates as a unit.
    public let word: String
    public let translation: String?
  }

  public struct TranslationOption: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let word: String
    public let audioUrl: String?
    public let romanization: String?
  }

  public struct Sentence: Codable, Hashable, Sendable {
    public let id: String
    public let sentence: String
    public let translation: String
    public let explanation: String?
    public let audioUrl: String?
    public let romanization: String?
    public let distractors: [String]
    public let ordersPending: Bool
    /// Other accepted tile orders of `sentence`, already split into its tiles.
    public let otherSentenceOrders: [[String]]
    /// Other accepted tile orders of `translation`, already split into its tiles.
    public let otherTranslationOrders: [[String]]
    /// Its translation is the sentence itself, as in a lesson in the learner's own language, so
    /// showing it gives the answer away.
    public let readsItself: Bool
  }

  public struct Word: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let word: String
    public let translation: String
    public let audioUrl: String?
    public let pronunciation: String?
    public let romanization: String?
    public let distractors: [String]
  }

  public let id: String
  public private(set) var kind: LessonStepKind
  public let content: Content
  public let sentence: Sentence?
  public let word: Word?
  public private(set) var wordBankOptions: [WordOption]
  public let sentenceWordOptions: [WordOption]
  public private(set) var readingPromptWords: [ReadingPromptWord]
  public let fillBlankOptions: [WordOption]
  public let translationOptions: [TranslationOption]
  public let vocabularyOptions: [Word]
  public let matchColumnsRightItems: [String]

  /// The same line built from tiles: what a learner who can't talk answers when it's from memory.
  /// Its meaning is one plain text, since a word that opened its translation would answer for them.
  public func building(_ memory: SpokenAnswerContent.FromMemory) -> LanguageExercise {
    var exercise = self
    exercise.kind = .reading
    exercise.wordBankOptions = memory.tiles
    exercise.readingPromptWords =
      sentence.map {
        [ReadingPromptWord(word: $0.translation, translation: nil)]
      } ?? []
    return exercise
  }
}
