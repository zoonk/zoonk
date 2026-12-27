import Foundation
import Observation
import ZoonkCore

/// Where somebody is on their way in.
public enum EnterStep: Hashable, Sendable {
  /// An adult's email, and the ways that aren't an adult's.
  case email
  case emailCode(String)
  case classCode
  /// The class as numbers.
  case number
  case pictures(Int)
  case cardCode(Int)
  /// The camera, until a card is in front of it.
  case camera
  /// A card's square was read, by this camera or the phone's own.
  case card(String)
  /// An older student's own email, which their school wrote for them.
  case studentEmail
  case studentCode(StudentEmail)
  /// Their code was right at more than one.
  case pickSchool([StudentsSchool])
  /// What they gave was right, on a device nobody said whose it is.
  case device
  case askTeacher(schoolLeft: Bool)
  /// The email or the phone a family's school has.
  case familyAddress
  /// Everything beyond the one message a link opens asks for a code.
  case familyLink(String)
  case familyCode(FamilyAddress, sentTo: String?)
  /// The code is right, and an adult is signed in here. The children may be theirs, or `isOther`: the
  /// school has that adult as somebody else already, so the page opens only without them.
  case familyAccount(FamilyAddress, code: String, name: String, isOther: Bool)
}

/// Why somebody isn't in yet, said where they are.
public enum EnterProblem: Hashable, Sendable {
  case disposableEmail, failed, gone, invalidAddress, linkGone, phoneNotReached, slowDown, tooMany,
    wrong
}

extension EnterProblem: Error {
  public init(_ error: any Error) {
    guard let refusal = error as? SchoolRefusal else {
      self = .failed
      return
    }

    self =
      switch (refusal.reason, refusal.code) {
      case _ where refusal.isTooManyTries: .tooMany
      case ("wrong", _), (_, "EMAIL_SIGN_IN_CODE_INVALID"): .wrong
      case ("gone", _), (_, "EMAIL_SIGN_IN_CODE_EXPIRED"), (_, "EMAIL_SIGN_IN_CODE_LOCKED"): .gone
      case ("unreadable", _): .invalidAddress
      case ("cantReach", _): .phoneNotReached
      case (_, "DISPOSABLE_EMAIL_NOT_ALLOWED"): .disposableEmail
      case (_, "RATE_LIMIT_EXCEEDED"): .slowDown
      default: .failed
      }
  }
}

/// The way in for the three. One request at a time, and leaving a step drops what it asked: a child
/// who went back may have handed the tablet on, and a late answer signs nobody in.
@MainActor
@Observable
public final class EnterFlow {
  public static let picturesToTap = 4

  /// A device a class shares opens on its numbers, never on an adult's email. A link opened over
  /// somebody's app opens on its own question, with nothing to go back to but their app.
  public private(set) var root: EnterStep
  public private(set) var path: [EnterStep] = []
  public private(set) var problem: EnterProblem?
  public private(set) var isBusy = false

  public var email = ""
  public var address = ""
  /// What an older student's school has for them. Never an adult's, whose email is another account's.
  public var studentEmail = ""
  /// The boxes of whichever code this step asks for, emptied with each try.
  public var code = "" {
    didSet { if !code.isEmpty { problem = nil } }
  }
  public private(set) var tapped: [String] = []

  /// The classes that share this device, the one shown first. Nil while they load.
  public private(set) var classes: [ClassNumbers]?
  public private(set) var classesFailed = false
  /// Whether a family's code can go to a phone.
  public private(set) var takesPhones = false

  private let waysIn: any WaysIn
  private let sessions: SchoolSessions
  @ObservationIgnored private var asking: Task<Void, Never>?
  /// What a child gave, held in memory while they say whose device it is.
  @ObservationIgnored private var given: ((_ isShared: Bool?) -> Void)?
  /// The same for a right code that opens more than one school.
  @ObservationIgnored private var picking: ((_ schoolId: String) -> Void)?

  public init(waysIn: any WaysIn, sessions: SchoolSessions) {
    self.waysIn = waysIn
    self.sessions = sessions
    root = sessions.here.classCodes.isEmpty ? .email : .number
    if root == .number { loadClasses() }
  }

  public var step: EnterStep { path.last ?? root }
  public var shownClass: ClassNumbers? { classes?.first }

  /// Where "I'm a student" leads.
  public var studentStart: EnterStep {
    root == .number || classes?.isEmpty == false ? .number : .classCode
  }

  /// Everybody a student's session would end on this device.
  public var peopleHere: [String] { sessions.here.people.map { $0.who.name ?? "" } }

  // MARK: Moving

  public func go(_ next: EnterStep) {
    if next == root {
      show([])
    } else {
      show(path.firstIndex(of: next).map { Array(path[...$0]) } ?? path + [next])
    }
  }

  /// The system's own back, which may leave several steps at once.
  public func show(_ next: [EnterStep]) {
    guard next != path else { return }
    leave()
    path = next
    if next.last != .device { given = nil }
    if case .pickSchool = next.last {} else { picking = nil }
    if step == .number, classes == nil { loadClasses() }
  }

  public func open(_ link: SchoolLink) {
    let step: EnterStep =
      switch link {
      case .card(let held): .card(held)
      case .message(let held): .familyLink(held)
      }

    if sessions.current == nil {
      show([step])
    } else {
      show([])
      root = step
    }

    sendCard()
  }

  /// The way in closed, or the step did.
  public func leave() {
    asking?.cancel()
    asking = nil
    isBusy = false
    problem = nil
    code = ""
    tapped = []
  }

  // MARK: An adult

  public func sendEmailCode() {
    let typed = Self.normalized(email)
    guard Self.isEmailLike(typed) else {
      problem = .invalidAddress
      return
    }

    ask {
      try await self.waysIn.sendEmailCode(to: typed)
      return { self.go(.emailCode(typed)) }
    }
  }

  // MARK: A student

  public func loadClasses() {
    let codes = sessions.here.classCodes
    classesFailed = false

    Task {
      var found: [ClassNumbers] = []
      var hasSchoolLeft = false
      var hasFailed = false

      for code in codes {
        do {
          found.append(try await waysIn.findClass(code))
        } catch let refusal as SchoolRefusal where refusal.reason == "schoolLeft" {
          hasSchoolLeft = true
        } catch APIError.notFound {
          // A code the school changed opens nothing, and the board has the new one.
        } catch {
          hasFailed = true
        }
      }

      guard classes == nil else { return }

      if found.isEmpty, hasFailed {
        classesFailed = true
      } else {
        classes = found
        if found.isEmpty, step == .number {
          show([hasSchoolLeft ? .askTeacher(schoolLeft: true) : .classCode])
        }
      }
    }
  }

  public func pick(_ one: ClassNumbers) {
    classes = [one] + (classes ?? []).filter { $0.code != one.code }
  }

  public func pick(_ student: ClassNumbers.Student) {
    go(student.way == .pictures ? .pictures(student.number) : .cardCode(student.number))
  }

  /// The last of them sends all, so there's nothing more to press.
  public func tap(picture: String) {
    guard !isBusy, case .pictures(let number) = step else { return }
    problem = nil
    tapped.append(picture)

    if tapped.count == Self.picturesToTap {
      let all = tapped.joined(separator: " ")
      tapped = []
      give(all, number: number)
    }
  }

  /// The camera read a square. Anything but a card of ours keeps it looking.
  public func read(square: String) {
    guard case .camera = step, let url = URL(string: square), case .card(let held) = SchoolLink(url)
    else {
      return
    }

    go(.card(held))
    sendCard()
  }

  /// Whoever is here leaves so a student can come in.
  public func endEveryone() {
    sessions.signOutEveryone()
    sendCard()
  }

  public func say(isShared: Bool) {
    given?(isShared)
  }

  /// A card is all a child needs, so it's sent as soon as it's read. Whoever is signed in here leaves
  /// first, and they say so: any page can open a card's address, and none may change whose phone this
  /// is.
  public func sendCard() {
    guard case .card(let held) = step, sessions.here.people.isEmpty else { return }
    send { try await self.waysIn.card(held, isShared: $0) }
  }

  private func give(_ what: String, number: Int) {
    guard let shown = shownClass else { return }
    let isKnown = sessions.here.classCodes.contains(shown.code)

    send {
      try await self.waysIn.student(
        classCode: shown.code, number: number, given: what, isShared: $0 ?? (isKnown ? true : nil))
    }
  }

  private func send(_ start: @escaping (_ isShared: Bool?) async throws -> NewSchoolSession) {
    let attempt = { (isShared: Bool?) in
      self.ask {
        try await self.sessions.open(try await start(isShared))
        return nil
      } refused: { error in
        switch (error, (error as? SchoolRefusal)?.reason) {
        case (_, "askDevice"): self.go(.device)
        case (_, "schoolLeft"): self.askTeacher(schoolLeft: true)
        case (_, "stopped"), (APIError.notFound, _): self.askTeacher(schoolLeft: false)
        default: return false
        }

        return true
      }
    }

    given = attempt
    attempt(nil)
  }

  @ObservationIgnored private var askedAsStudent: StudentEmail?

  /// The answer is the same for an email no school has, so the next step says "if".
  public func sendStudentCode() {
    let typed = studentEmail.trimmingCharacters(in: .whitespacesAndNewlines)
    guard !typed.isEmpty else { return }
    // The same address keeps its try, so an earlier code still on its way opens it too.
    let email =
      askedAsStudent.flatMap { $0.address == typed ? $0 : nil }
      ?? StudentEmail(address: typed, attempt: UUID())
    askedAsStudent = email
    sendStudentCode(to: email)
  }

  private func sendStudentCode(to email: StudentEmail) {
    ask {
      try await self.waysIn.sendStudentCode(to: email)
      return { self.go(.studentCode(email)) }
    }
  }

  public func pick(schoolId: String) {
    picking?(schoolId)
  }

  /// Each question a right code leads to sends that same code again with its answer.
  private func enter(_ email: StudentEmail, code: String, isShared: Bool?, schoolId: String?) {
    ask {
      switch try await self.waysIn.student(
        email, code: code, isShared: isShared, schoolId: schoolId)
      {
      case .started(let session):
        try await self.sessions.open(session)
        return nil
      case .pickSchool(let schools):
        return {
          self.go(.pickSchool(schools))
          self.picking = {
            self.enter(email, code: code, isShared: isShared, schoolId: $0)
          }
        }
      }
    } refused: { error in
      switch (error as? SchoolRefusal)?.reason {
      case "askDevice":
        self.go(.device)
        self.given = { self.enter(email, code: code, isShared: $0, schoolId: schoolId) }
        return true
      case "gone":
        // It ended while they were asked, so they're back where another one is sent.
        self.go(.studentCode(email))
        return false
      default: return false
      }
    }
  }

  /// Over the numbers, so going back is for the next child.
  private func askTeacher(schoolLeft: Bool) {
    let start = studentStart
    let under =
      path.firstIndex(of: start).map { Array(path[...$0]) } ?? (start == root ? [] : [start])
    show(under + [.askTeacher(schoolLeft: schoolLeft)])
  }

  // MARK: A family

  @ObservationIgnored private var asked: (address: String, attempt: UUID)?

  /// Which of the two ways a family's code goes, read as they open their door.
  public func readFamilyDoor() async {
    // Unanswered, it asks for an email, which every code can reach.
    if let answer = try? await waysIn.familyCodeReachesPhones() { takesPhones = answer }
  }

  public func sendFamilyCode() {
    switch step {
    case .familyAddress:
      let typed = address.trimmingCharacters(in: .whitespacesAndNewlines)
      guard !typed.isEmpty else { return }
      // The same address keeps its try, so an earlier code still on its way opens it too.
      if asked?.address != typed { asked = (typed, UUID()) }
      if let asked { sendFamilyCode(to: .typed(asked.address, attempt: asked.attempt)) }
    case .familyLink(let link): sendFamilyCode(to: .link(link))
    case .familyCode(let address, _): sendFamilyCode(to: address)
    default: break
    }
  }

  private func sendFamilyCode(to address: FamilyAddress) {
    ask {
      let sentTo = try await self.waysIn.sendFamilyCode(to: address)
      return { self.go(.familyCode(address, sentTo: sentTo)) }
    }
  }

  /// The account signed in here is theirs, so the children go to it.
  public func joinAccount() {
    guard case .familyAccount(let address, let code, _, _) = step else { return }
    enter(address, code: code, joins: true)
  }

  /// Somebody else's account: it leaves this device, and the family gets a session of its own.
  public func notMe() {
    guard case .familyAccount(let address, let code, _, _) = step else { return }
    if let current = sessions.current { sessions.signOut(current) }
    enter(address, code: code, joins: false)
  }

  private func enter(_ address: FamilyAddress, code: String, joins: Bool) {
    let adult = sessions.current.flatMap { $0.who.kind == .adult ? $0.session : nil }

    ask {
      if let started = try await self.waysIn.family(
        address, code: code, as: adult, joinsAccount: joins)
      {
        try await self.sessions.open(started)
      } else {
        await self.sessions.reread()
      }

      return { self.hasJoined = true }
    } refused: { error in
      guard let refusal = error as? SchoolRefusal,
        refusal.reason == "adultSignedIn" || refusal.reason == "otherPerson"
      else {
        return false
      }

      self.ask(
        about: refusal.name ?? self.sessions.current?.who.name ?? "",
        isOther: refusal.reason == "otherPerson", address, code: code)
      return true
    }
  }

  /// In place of the last question about them, which its answer led here from.
  private func ask(about name: String, isOther: Bool, _ address: FamilyAddress, code: String) {
    let before = path.filter { if case .familyAccount = $0 { false } else { true } }
    show(before + [.familyAccount(address, code: code, name: name, isOther: isOther)])
  }

  /// The children are in the account that was here already, which changes nobody's session.
  public private(set) var hasJoined = false

  // MARK: Any code

  /// The boxes are full.
  public func check(_ typed: String) {
    // Empty boxes, so the next try starts by typing.
    code = ""

    switch step {
    case .emailCode(let email):
      ask {
        try await self.sessions.open(try await self.waysIn.account(email: email, code: typed))
        return nil
      }
    case .classCode:
      ask {
        let found = try await self.waysIn.findClass(typed)
        return {
          self.pick(found)
          self.go(.number)
        }
      } refused: { error in
        guard (error as? SchoolRefusal)?.reason == "schoolLeft" else { return false }
        self.askTeacher(schoolLeft: true)
        return true
      }
    case .cardCode(let number): give(typed, number: number)
    case .studentCode(let email):
      // A tablet classes share doesn't ask whose it is.
      let isKnown = !sessions.here.classCodes.isEmpty
      enter(email, code: typed, isShared: isKnown ? true : nil, schoolId: nil)
    case .familyCode(let address, _): enter(address, code: typed, joins: false)
    default: break
    }
  }

  public func sendAgain() {
    switch step {
    case .emailCode(let email):
      ask {
        try await self.waysIn.sendEmailCode(to: email)
        return nil
      }
    case .studentCode(let email): sendStudentCode(to: email)
    case .familyCode: sendFamilyCode()
    default: break
    }
  }

  /// `request` returns what follows it, run only while its step is still there. `refused` says whether
  /// it took the refusal somewhere, which this then doesn't show.
  private func ask(
    _ request: @escaping () async throws -> (() -> Void)?,
    refused: @escaping (any Error) -> Bool = { _ in false }
  ) {
    guard !isBusy else { return }
    isBusy = true
    problem = nil

    asking = Task {
      do {
        let next = try await request()
        guard !Task.isCancelled else { return }
        isBusy = false
        next?()
      } catch {
        // Somebody who went back meanwhile reads nothing about it.
        guard !Task.isCancelled else { return }
        isBusy = false
        if !refused(error) { problem = problem(of: error) }
      }
    }
  }

  /// Something that isn't there is a wrong code, except where a link or a message led to it.
  private func problem(of error: any Error) -> EnterProblem {
    if case APIError.notFound = error {
      return switch step {
      case .familyCode, .familyLink: .linkGone
      default: .wrong
      }
    }

    return EnterProblem(error)
  }

  private static func normalized(_ typed: String) -> String {
    typed.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
  }

  /// A light check: the server has the last word.
  private static func isEmailLike(_ email: String) -> Bool {
    let parts = email.split(separator: "@", omittingEmptySubsequences: false)
    return parts.count == 2 && !parts[0].isEmpty && parts[1].contains(".")
      && !email.contains(where: \.isWhitespace)
  }
}
