import Foundation

/// A test's pile of answer sheets, as its school has it.
public struct Pile: Codable, Hashable, Sendable {
  /// A question as one version of the sheet has it.
  public struct Row: Codable, Hashable, Sendable {
    public let questionID: String
    /// None is room to write.
    public let choices: Int
    /// The room there is to write, in millimeters.
    public let boxHeight: Double?
    /// Nil where its key was wrong, which gives everyone its point.
    public let right: Int?

    public init(questionID: String, choices: Int, boxHeight: Double? = nil, right: Int? = nil) {
      self.questionID = questionID
      self.choices = choices
      self.boxHeight = boxHeight
      self.right = right
    }
  }

  /// One that was printed.
  public struct Sheet: Codable, Hashable, Sendable {
    public let number: Int
    /// The version of the test on it.
    public let variant: String
    /// Whose it is, by enrollment. Nil for one printed with no name.
    public var studentID: String?
    /// The questions the school has of it, counted from 1.
    public var rowsRead: [Int]

    public init(number: Int, variant: String, studentID: String?, rowsRead: [Int] = []) {
      self.number = number
      self.variant = variant
      self.studentID = studentID
      self.rowsRead = rowsRead
    }
  }

  public struct Student: Codable, Hashable, Identifiable, Sendable {
    /// Their enrollment.
    public let id: String
    public let personID: String
    public var name: ShownName

    public init(id: String, personID: String? = nil, name: ShownName) {
      self.id = id
      self.personID = personID ?? id
      self.name = name
    }
  }

  public let assignmentID: String
  public let className: String
  public let schoolID: String
  public let seenBy: String
  /// What the test's sheets say they're from.
  public let number: Int
  /// What its sheets were printed on.
  public let paper: PaperSize
  /// A test before anything was taught, which is no mark.
  public let isFirst: Bool
  /// By version.
  public let layouts: [String: [Row]]
  public var sheets: [Sheet]
  public var students: [Student]

  public init(
    assignmentID: String, className: String, schoolID: String, seenBy: String, number: Int,
    paper: PaperSize, isFirst: Bool = false, layouts: [String: [Row]], sheets: [Sheet],
    students: [Student]
  ) {
    self.assignmentID = assignmentID
    self.className = className
    self.schoolID = schoolID
    self.seenBy = seenBy
    self.number = number
    self.paper = paper
    self.isFirst = isFirst
    self.layouts = layouts
    self.sheets = sheets
    self.students = students
  }

  /// As a device keeps it: first names alone.
  public var withFirstNames: Pile {
    var pile = self
    for index in pile.students.indices {
      let name = pile.students[index].name
      pile.students[index].name = ShownName(
        full: name.kept, initials: name.initials, kept: name.kept, short: name.kept)
    }
    return pile
  }

  /// As if the school had what this device read and couldn't send yet, so a pile left halfway goes on
  /// from there.
  public func with(_ onDevice: [SheetOnDevice]) -> Pile {
    let owners = Dictionary(onDevice.map { ($0.sheet, $0.studentID) }) { $1 }
    var pile = self

    for index in pile.sheets.indices {
      let sheet = pile.sheets[index]
      let questions = (layouts[sheet.variant] ?? []).map(\.questionID)
      let rows = onDevice.filter { $0.sheet == sheet.number }.flatMap(\.answers)
        .compactMap { answer in questions.firstIndex(of: answer.questionID).map { $0 + 1 } }
      // Whoever wrote on another sheet left the one with their name.
      let wroteElsewhere =
        sheet.rowsRead.isEmpty && owners.values.contains { $0 == sheet.studentID }
      pile.sheets[index].studentID =
        owners[sheet.number] ?? (wroteElsewhere ? nil : sheet.studentID)
      pile.sheets[index].rowsRead += rows
    }

    return pile
  }
}

/// One page of a test this device read, on its way to the school. Its marks are places, and only what
/// was written is a picture.
public struct SheetOnDevice: Codable, Hashable, Sendable {
  public struct Answer: Codable, Hashable, Sendable {
    public let id: UUID
    public let questionID: String
    public let choice: Int?
    /// Two were marked and both were meant, which is an answer and a wrong one.
    public var isBoth = false
  }

  public let assignmentID: String
  public let by: String
  public let at: Date
  /// The enrollment it's from.
  public let studentID: String
  public let sheet: Int
  public let page: Int
  public let answers: [Answer]
  /// What was written in its boxes, by question.
  public let pictures: [String: Data]

  /// What the waiting change is about.
  public var place: String { "\(assignmentID):\(sheet):\(page)" }

  /// The sheet a refused change was about, when it's one of `assignmentID`'s.
  public static func sheet(of place: String, in assignmentID: String) -> Int? {
    let parts = place.split(separator: ":")
    return parts.count == 3 && parts[0] == assignmentID ? Int(parts[1]) : nil
  }
}

/// The test being read, with where everything is on each page of each version.
public struct PilePaper: Sendable {
  public let pile: Pile
  public let pages: [String: [SheetPage]]

  public init(_ pile: Pile) {
    self.pile = pile
    pages = pile.layouts.mapValues { rows in
      layoutSheet(
        pile.paper,
        rows.enumerated().map { index, row in
          SheetQuestion(
            number: index + 1, choices: row.choices > 0 ? row.choices : nil,
            boxHeight: row.choices > 0 ? nil : row.boxHeight)
        })
    }
  }

  func printed(_ number: Int) -> Pile.Sheet? { pile.sheets.first { $0.number == number } }

  func student(_ id: String?) -> Pile.Student? { pile.students.first { $0.id == id } }

  func pages(of number: Int) -> [SheetPage] {
    printed(number).flatMap { pages[$0.variant] } ?? []
  }
}

extension SheetPage {
  var numbers: [Int] { bubbles.map(\.number) + written.map(\.number) }
}
