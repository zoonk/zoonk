import Foundation

/// Waiting for a person: whose it is, or what a row says.
public struct AskedPage: Sendable {
  public fileprivate(set) var settled: SettledPage
  /// Who a person said it's from, by enrollment. Nil while nobody had to.
  public var studentID: String?
  /// Nothing is on any page of it, and only a person knows whether its student was there.
  public var isBlank = false

  public var read: PageRead { settled.read }

  public mutating func answer(_ number: Int, _ choice: Int?, isBoth: Bool = false) {
    settled.read.choices[number] = .some(choice)
    if isBoth { settled.read.both.insert(number) }
    settled.doubts.removeAll { $0.number == number }
  }
}

/// Whose page was just read, and how it went.
public struct ShownRead: Hashable, Sendable {
  public struct Score: Hashable, Sendable {
    public let got: Int
    public let of: Int
  }

  public let sheet: Int
  public let personID: String
  public let name: ShownName
  /// Read before, so nothing of it was added.
  public let isAgain: Bool
  public let pagesRead: Int
  public let pagesOf: Int
  /// Nil while another page of theirs is missing, when it wasn't all read now, and for a test that's no
  /// mark.
  public let score: Score?
  /// Boxes with something written in them.
  public let waiting: Int
}

/// A pile as far as this device got, by the number each sheet's code has. As the web's `pile-book`.
public struct PileBook: Sendable {
  /// One page nobody has a doubt about, on its way to the school.
  public struct SavedPage: Sendable {
    let studentID: String
    let layout: SheetPage
    let read: PageRead
  }

  /// What one page changed.
  public struct Step: Sendable {
    public var saved: [SavedPage] = []
    /// Nil when the page says nothing new to whoever holds the phone.
    public var shown: ShownRead?
    /// The sheet is of somebody who isn't in this class.
    public var isStranger = false
  }

  public struct MissingPages: Hashable, Identifiable, Sendable {
    public let personID: String
    public let name: ShownName
    public let sheet: Int
    public let pages: [Int]
    public var id: Int { sheet }
  }

  public struct Count: Sendable {
    public let count: Int
    public let of: Int
    /// Who has nothing read yet, for a sheet with no name.
    public let unread: [Pile.Student]
  }

  /// What this device read of one sheet.
  private struct SheetRead {
    var studentID: String
    var got = 0
    var of = 0
    var pages: [Int] = []
    var waiting = 0
  }

  private var paper: PilePaper
  public private(set) var asked: [AskedPage] = []
  /// Pages with nothing on them, of sheets nothing else was read of yet.
  private var empty: [Int: [PageRead]] = [:]
  private var sheets: [Int: SheetRead] = [:]

  public init(_ paper: PilePaper) { self.paper = paper }

  /// The same pile, as the school has it by now.
  public mutating func follow(_ newer: PilePaper) { paper = newer }

  /// The pages of a sheet the school or this device has. A page is in once all its rows are.
  private func pagesIn(_ number: Int) -> [Int] {
    let atSchool = Set(paper.printed(number)?.rowsRead ?? [])
    let here = sheets[number]?.pages ?? []
    return paper.pages(of: number)
      .filter { here.contains($0.page) || atSchool.isSuperset(of: $0.numbers) }.map(\.page)
  }

  /// Whose sheet it is. Nil for one with no name, or whose student wrote on another.
  private func owner(of number: Int) -> String? {
    if let here = sheets[number] { return here.studentID }
    guard let sheet = paper.printed(number) else { return nil }
    if !sheet.rowsRead.isEmpty { return sheet.studentID }
    let hasAnother = sheets.values.contains { $0.studentID == sheet.studentID }
    return hasAnother || paper.student(sheet.studentID) == nil ? nil : sheet.studentID
  }

  /// Whose the page a person is asked about is.
  public func student(of asked: AskedPage) -> Pile.Student? {
    paper.student(asked.studentID ?? owner(of: asked.read.sheet))
  }

  /// A question whose key was wrong gives everyone its point.
  public func isRight(_ variant: String, _ number: Int, _ answer: Int?) -> Bool {
    let rows = paper.pile.layouts[variant] ?? []
    let right = rows.indices.contains(number - 1) ? rows[number - 1].right : nil
    return right == nil || right == answer
  }

  private func show(_ number: Int, isAgain: Bool = false) -> ShownRead? {
    guard let student = paper.student(owner(of: number)) else { return nil }
    let here = sheets[number]
    let of = paper.pages(of: number).count
    let isScored =
      here.map { $0.pages.count == of && $0.of > 0 } == true && !isAgain && !paper.pile.isFirst

    return ShownRead(
      sheet: number, personID: student.personID, name: student.name, isAgain: isAgain,
      pagesRead: pagesIn(number).count + (empty[number] ?? []).count, pagesOf: of,
      score: isScored ? here.map { .init(got: $0.got, of: $0.of) } : nil,
      waiting: here?.waiting ?? 0)
  }

  /// A page with no doubt left, and with it the empty ones of the same sheet that came before.
  private mutating func save(_ read: PageRead, of studentID: String) -> Step {
    let number = read.sheet
    let others = (empty[number] ?? []).filter { $0.page != read.page }
    let layouts = paper.pages(of: number)
    let saved = ([read] + others).compactMap { one in
      layouts.first { $0.page == one.page }.map {
        SavedPage(studentID: studentID, layout: $0, read: one)
      }
    }
    var sheet = sheets[number] ?? SheetRead(studentID: studentID)
    for page in saved { add(page, to: &sheet) }
    empty[number] = nil
    sheets[number] = sheet
    return Step(saved: saved, shown: show(number))
  }

  /// Adds a page by the key in the device. A question whose key was wrong gives everyone its point.
  private func add(_ page: SavedPage, to sheet: inout SheetRead) {
    let rows = paper.pile.layouts[page.read.variant] ?? []

    for number in page.layout.numbers
    where rows.indices.contains(number - 1) && rows[number - 1].choices > 0 {
      sheet.of += 1
      let choice = page.read.choices[number] ?? nil
      if isRight(page.read.variant, number, choice) { sheet.got += 1 }
    }

    sheet.studentID = page.studentID
    sheet.pages.append(page.read.page)
    sheet.waiting += page.read.pictures.values.count { $0 != nil }
  }

  /// Every page in line that needs nobody anymore, such as another page of a sheet somebody just put a
  /// name to.
  private mutating func goOn() -> Step {
    var step = Step()

    while let one = asked.first {
      let owner = one.studentID ?? owner(of: one.read.sheet)

      if pagesIn(one.read.sheet).contains(one.read.page) {
        asked.removeFirst()
      } else if let owner, one.settled.doubts.isEmpty, !one.isBlank {
        asked.removeFirst()
        let next = save(one.read, of: owner)
        step.saved += next.saved
        step.shown = next.shown
      } else {
        break
      }
    }

    return step
  }

  /// Changes the page a person is asked about, and goes on as far as nobody is needed.
  public mutating func answerAsked(_ change: (inout AskedPage) -> Void) -> Step {
    if !asked.isEmpty { change(&asked[0]) }
    return goOn()
  }

  /// Lets go of the page a person is asked about. For an empty sheet, of all of it: its student wasn't
  /// there.
  public mutating func skipAsked() -> Step {
    if let first = asked.first {
      if first.isBlank { empty[first.read.sheet] = nil }
      asked.removeFirst()
    }

    return goOn()
  }

  /// The school turned a sheet down, so it's back on the pile to be read again.
  public mutating func putBack(_ number: Int) { sheets[number] = nil }

  /// One page that was read. What it still needs from a person goes in line, and the rest is saved at
  /// once. A page with nothing on it says nothing alone: it waits for the others of its sheet, whatever
  /// order the pile is in, and when they're all empty a person says whether its student was there.
  public mutating func take(_ settled: SettledPage) -> Step {
    let number = settled.read.sheet
    let page = settled.read.page
    let pagesIn = pagesIn(number)
    let owner = owner(of: number)

    if paper.printed(number) == nil || (!pagesIn.isEmpty && paper.student(owner) == nil) {
      return Step(isStranger: true)
    }

    if pagesIn.contains(page) { return Step(shown: show(number, isAgain: true)) }

    if settled.isUntouched, pagesIn.isEmpty {
      let pages = (empty[number] ?? []).filter { $0.page != page } + [settled.read]
      empty[number] = pages

      if pages.count == paper.pages(of: number).count, owner != nil {
        asked.append(AskedPage(settled: settled, isBlank: true))
        return Step()
      }

      return Step(shown: show(number))
    }

    if let owner, settled.doubts.isEmpty { return save(settled.read, of: owner) }
    asked.append(AskedPage(settled: settled))
    return Step()
  }

  /// Whose sheet has a page that never came, and which.
  public var missing: [MissingPages] {
    paper.pile.sheets.compactMap { sheet in
      let number = sheet.number
      let seen = Set(pagesIn(number) + (empty[number] ?? []).map(\.page))
      let pages = paper.pages(of: number).map(\.page).filter { !seen.contains($0) }
      guard let student = paper.student(owner(of: number)), !seen.isEmpty, !pages.isEmpty else {
        return nil
      }

      return MissingPages(
        personID: student.personID, name: student.name, sheet: number, pages: pages)
    }
  }

  /// How many students' tests are all here.
  public var count: Count {
    var some: Set<String> = []
    var whole: Set<String> = []

    for number in paper.pile.sheets.map(\.number) {
      let pages = pagesIn(number)
      guard !pages.isEmpty, let owner = owner(of: number) else { continue }
      some.insert(owner)
      if pages.count == paper.pages(of: number).count { whole.insert(owner) }
    }

    let students = paper.pile.students
    return Count(
      count: students.count { whole.contains($0.id) }, of: students.count,
      unread: students.filter { !some.contains($0.id) })
  }
}

extension SheetOnDevice {
  /// The page as the school takes it.
  public init(_ page: PileBook.SavedPage, of pile: Pile, at now: Date) {
    let rows = pile.layouts[page.read.variant] ?? []
    let questions = page.layout.numbers.filter { rows.indices.contains($0 - 1) }
    assignmentID = pile.assignmentID
    by = pile.seenBy
    at = now
    studentID = page.studentID
    sheet = page.read.sheet
    self.page = page.read.page
    answers = questions.map {
      Answer(
        id: UUID(), questionID: rows[$0 - 1].questionID, choice: page.read.choices[$0] ?? nil,
        isBoth: page.read.both.contains($0))
    }
    pictures = Dictionary(
      questions.compactMap { number in
        (page.read.pictures[number] ?? nil).map { (rows[number - 1].questionID, $0) }
      }
    ) { $1 }
  }
}
