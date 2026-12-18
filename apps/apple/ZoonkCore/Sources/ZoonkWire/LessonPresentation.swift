import Foundation

/// What leads a lesson screen: core's `LENS_FORMS`.
public enum LessonForm: String, Codable, Hashable, Sendable, CaseIterable {
  case diagram, explorable, table, chart, timeline, workedSteps, code, scene
  case unrecognized = "__unknown_api_value__"

  /// Drawn with the lessons' explore renderers (core's `DRAWN_FORMS`).
  public var isDrawn: Bool {
    switch self {
    case .diagram, .explorable, .chart, .timeline, .code: true
    case .table, .workedSteps, .scene, .unrecognized: false
    }
  }
}

/// A screen drawn in one form: an explored activity, a table, worked steps or a scene.
public enum LessonFormContent: Codable, Hashable, Sendable {
  public struct Table: Codable, Hashable, Sendable {
    public let headings: [String]
    public let rows: [[String]]

    public init(headings: [String], rows: [[String]]) {
      self.headings = headings
      self.rows = rows
    }
  }

  case drawing(form: LessonForm, explore: ActivityExploreContent)
  case table(Table)
  case steps([String])
  case scene(String)

  private enum CodingKeys: String, CodingKey {
    case explore, form, scene, steps, table
  }

  public var form: LessonForm {
    switch self {
    case .drawing(let form, _): form
    case .table: .table
    case .steps: .workedSteps
    case .scene: .scene
    }
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    let form = try container.decode(LessonForm.self, forKey: .form)

    switch form {
    case .table: self = .table(try container.decode(Table.self, forKey: .table))
    case .workedSteps: self = .steps(try container.decode([String].self, forKey: .steps))
    case .scene: self = .scene(try container.decode(String.self, forKey: .scene))
    case .unrecognized: throw UnsupportedAPIEnum()
    case .diagram, .explorable, .chart, .timeline, .code:
      self = .drawing(
        form: form, explore: try container.decode(ActivityExploreContent.self, forKey: .explore))
    }
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(form, forKey: .form)

    switch self {
    case .drawing(_, let explore): try container.encode(explore, forKey: .explore)
    case .table(let table): try container.encode(table, forKey: .table)
    case .steps(let steps): try container.encode(steps, forKey: .steps)
    case .scene(let scene): try container.encode(scene, forKey: .scene)
    }
  }
}

/// A buddy drawing the learner applied to one screen; it leads that screen until undone.
public struct AppliedFigure: Codable, Hashable, Sendable {
  public let changeId: String
  public let explore: ActivityExploreContent
  public let form: LessonForm
  public let stepId: String

  public init(changeId: String, explore: ActivityExploreContent, form: LessonForm, stepId: String) {
    self.changeId = changeId
    self.explore = explore
    self.form = form
    self.stepId = stepId
  }
}

/// Core's `presentationSchema`: how the lesson's first explanation is shown for this learner's
/// goal, the forms ready to flip to, the ones that can be prepared, and the world example line.
public struct LessonPresentation: Codable, Hashable, Sendable {
  /// Absent when a POST answers with the view alone: the applied drawings are kept as they were.
  public let applied: [AppliedFigure]?
  public let available: [LessonForm]
  public let lead: LessonForm?
  public let original: LessonForm?
  public let ready: [LessonFormContent]
  public let stepId: String
  /// Explanations whose picture the learner's settings leave out, on any screen of the lesson.
  public let suppressedPictureStepIds: [String]?
  public let worldLine: String?

  private enum CodingKeys: String, CodingKey {
    case applied, available, lead, original, ready, stepId, suppressedPictureStepIds, worldLine
  }

  public init(
    stepId: String, original: LessonForm? = nil, lead: LessonForm? = nil,
    ready: [LessonFormContent] = [], available: [LessonForm] = [], worldLine: String? = nil,
    applied: [AppliedFigure]? = nil, suppressedPictureStepIds: [String]? = nil
  ) {
    self.applied = applied
    self.suppressedPictureStepIds = suppressedPictureStepIds
    self.available = available
    self.lead = lead
    self.original = original
    self.ready = ready
    self.stepId = stepId
    self.worldLine = worldLine
  }

  /// A form or drawing this build doesn't know is left out, never the whole view.
  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    applied = try container.decodeIfPresent([Lenient<AppliedFigure>].self, forKey: .applied)?
      .compactMap(\.value)
    available = try container.decode([LessonForm].self, forKey: .available).filter {
      $0 != .unrecognized
    }
    lead = try container.decodeIfPresent(LessonForm.self, forKey: .lead).flatMap {
      $0 == .unrecognized ? nil : $0
    }
    original = try container.decodeIfPresent(LessonForm.self, forKey: .original).flatMap {
      $0 == .unrecognized ? nil : $0
    }
    ready = try container.decode([Lenient<LessonFormContent>].self, forKey: .ready).compactMap(
      \.value)
    stepId = try container.decode(String.self, forKey: .stepId)
    suppressedPictureStepIds = try container.decodeIfPresent(
      [String].self, forKey: .suppressedPictureStepIds)
    worldLine = try container.decodeIfPresent(String.self, forKey: .worldLine)
  }
}

/// A buddy drawing: drawn and checked by the lessons' own checks before `content` arrives.
public struct TutorFigure: Codable, Hashable, Sendable {
  public enum Status: String, Codable, Hashable, Sendable {
    case drawing, ready, failed
    case unrecognized = "__unknown_api_value__"
  }

  /// Null until it's drawn and passed the checks; a drawing this build can't read stays null.
  public let content: ActivityExploreContent?
  public let form: LessonForm
  public let id: String
  public let status: Status

  public init(id: String, status: Status, form: LessonForm, content: ActivityExploreContent? = nil)
  {
    self.content = content
    self.form = form
    self.id = id
    self.status = status
  }

  private enum CodingKeys: String, CodingKey {
    case content, form, id, status
  }

  public init(from decoder: any Decoder) throws {
    let container = try decoder.container(keyedBy: CodingKeys.self)
    content = (try? container.decodeIfPresent(ActivityExploreContent.self, forKey: .content)) ?? nil
    form = try container.decode(LessonForm.self, forKey: .form)
    id = try container.decode(String.self, forKey: .id)
    status = try container.decode(Status.self, forKey: .status)
  }

  public func encode(to encoder: any Encoder) throws {
    var container = encoder.container(keyedBy: CodingKeys.self)
    try container.encode(content, forKey: .content)
    try container.encode(form, forKey: .form)
    try container.encode(id, forKey: .id)
    try container.encode(status, forKey: .status)
  }
}

/// Decodes to nil instead of failing the list it's in.
private struct Lenient<Value: Decodable>: Decodable {
  let value: Value?

  init(from decoder: any Decoder) throws {
    value = try? Value(from: decoder)
  }
}
