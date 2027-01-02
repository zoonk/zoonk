import Foundation
import Observation

/// One piece of material in a composer, as its chip shows it. Pasted text, and a guest's link,
/// stay on the device until the learner sends; a file, a photo and an account's link are added as
/// they come in.
struct BoxMaterial: Identifiable, Equatable {
  enum Kind: Equatable {
    case file
    case photo
    case link
    case text
    /// Brought back from a goal sent before, with only its title.
    case sent
  }

  let id: String
  let kind: Kind
  /// A file's name, a link's address or the pasted text.
  var value: String
  var thumbnail: Data?
  /// Once added; nil while it's held on the device or still being added.
  var source: AttachedSource?
  var isAdding = false
  /// A guest's material past their bounds, refused whole: its chip says why, and it's never sent.
  var overBound: GuestMaterialBound?

  init(kind: Kind, value: String, thumbnail: Data? = nil, isAdding: Bool = false) {
    id = UUID().uuidString
    self.kind = kind
    self.value = value
    self.thumbnail = thumbnail
    self.isAdding = isAdding
  }

  init(sent source: AttachedSource) {
    id = source.id
    kind = .sent
    value = source.title ?? ""
    self.source = source
  }

  /// Held on the device until the learner sends.
  var isHeld: Bool { source == nil && !isAdding && overBound == nil }

  /// A file, a photo or a link takes one of the learner's uploads; pasted text takes none.
  var takesUpload: Bool { kind == .file || kind == .photo || kind == .link }

  /// What the chip names it by.
  var title: String {
    switch kind {
    case .text:
      PastedMaterial.title(of: value).nonEmpty ?? AttachedSource.untitled
    case .link:
      // Until the page is read, its title is its address.
      source?.title.flatMap { value.contains($0) ? nil : $0.nonEmpty } ?? Self.host(of: value)
    case .file, .photo:
      value.nonEmpty ?? source?.shownTitle ?? ""
    case .sent:
      source?.shownTitle ?? AttachedSource.untitled
    }
  }

  private static func host(of address: String) -> String {
    guard let host = URLComponents(string: address)?.host, !host.isEmpty else {
      return address
    }

    return host.hasPrefix("www.") ? String(host.dropFirst(4)) : host
  }

  fileprivate func input(language: String?) -> MaterialInput {
    kind == .link ? .link(value, language: language) : .text(value, language: language)
  }
}

/// What a composer holds and how adding to it goes: its material, what adding or sending said,
/// and a send waiting for material still being added. The screen keeps it above its panes, so
/// folding or rotating keeps it, and leaves it as the screen's visit ends.
@MainActor
@Observable
final class MaterialComposer {
  enum Focus: Equatable {
    case paperclip
    case words
  }

  /// Core's `MAX_GOAL_SOURCES` for a goal; one for an answer to an ask.
  let capacity: Int
  /// A free tool's box takes a guest's files and links as an account's, within a guest's bounds;
  /// the goal box asks a guest for an account instead.
  let guestsAttach: Bool
  var items: [BoxMaterial] {
    didSet {
      if let draft, !submitted, oldValue.sourceIDs != items.sourceIDs {
        draft.save(items.sourceIDs)
      }
    }
  }

  private var draft: StartMaterialDraft?
  private var submitted = false

  func restore(_ draft: StartMaterialDraft) {
    guard draft.isCurrent, items.isEmpty, !submitted, let saved = draft.restored() else { return }
    items = saved.sources.map { source in
      BoxMaterial(
        sent: AttachedSource(id: source.id, title: source.title, readStatus: source.readStatus))
    }
    self.draft = draft
  }

  func handedOff() {
    if !submitted, !items.sourceIDs.isEmpty {
      draft?.save([])
    }
    submitted = true
  }

  /// Back makes the visible material unsent again, even without another edit.
  func returnedToStart() {
    guard submitted else { return }
    submitted = false
    if !items.sourceIDs.isEmpty {
      draft?.save(items.sourceIDs)
    }
  }

  /// Words typed where the words are the material, as an answer to an ask.
  var words = ""
  private let refusalClock = OpeningAlarm()
  private let allowanceClock = OpeningAlarm()
  private var lastFailure: MaterialFailure?
  private(set) var failure: MaterialFailure? {
    get {
      if case .notice(let limit) = lastFailure,
        limit.isOpen(at: refusalClock.now(waking: limit.availableAt))
      {
        return nil
      }
      return lastFailure
    }
    set { lastFailure = newValue }
  }

  func shownUploads(_ read: PlanAllowance?) -> (allowance: Allowance, limit: HelpLimit?)? {
    guard let uploads = read?.shownUploads(spent: spentUploads) else { return nil }
    if let limit = uploads.limit, limit.isOpen(at: allowanceClock.now(waking: limit.availableAt)) {
      return nil
    }
    return uploads
  }

  var showsSignUp = false
  private(set) var isSending = false
  private var pendingUploads = 0
  private var uploadedSources: Set<String> = []
  var spentUploads: Int { pendingUploads + uploadedSources.count }
  /// The pasted text whose sheet is open.
  var openedID: String?
  /// Where focus goes next, once the view takes it.
  var focus: Focus?

  @ObservationIgnored private var adding: [String: Task<Void, Never>] = [:]
  @ObservationIgnored private var sending: Task<Void, Never>?
  /// Each visit's number: what a visit started says nothing once it's left.
  @ObservationIgnored private var visit = 0

  init(
    capacity: Int = AttachedSource.maxPerGoal, items: [BoxMaterial] = [], guestsAttach: Bool = false
  ) {
    self.capacity = capacity
    self.items = items
    self.guestsAttach = guestsAttach
  }

  var hasRoom: Bool { items.count < capacity }
  var isAdding: Bool { items.contains(where: \.isAdding) }

  var opened: BoxMaterial? {
    items.first { $0.id == openedID && $0.kind == .text }
  }

  /// Takes a paste that's a lone link or too long for the words as material, and refuses whole a
  /// text too long to read or one past the material a goal holds. False leaves it in the words.
  /// Where `words` are the material, a paste that would be a chip on its own takes them with it,
  /// the paste where it landed; a shorter one goes in the words.
  func paste(
    _ edit: TextEdit, limit: Int, isGuest: Bool, atUploadsLimit: Bool, language: String? = nil,
    wordsAreMaterial: Bool = false, onboarding: OnboardingStore
  ) -> Bool {
    let pasted = String(edit.inserted)
    let alone = TextEdit("", replacing: "".startIndex..<"".endIndex, with: pasted)

    guard wordsAreMaterial, PastedMaterial(alone, limit: limit) != .inline else {
      return take(
        edit, limit: limit, isGuest: isGuest, atUploadsLimit: atUploadsLimit, language: language,
        onboarding: onboarding)
    }

    let old = String(edit.before.base)
    let new = String(edit.before) + edit.inserted + edit.after
    let held = items.count
    let taken = take(
      TextEdit(old, replacing: old.startIndex..<old.endIndex, with: new), limit: limit,
      isGuest: isGuest, atUploadsLimit: atUploadsLimit, language: language, onboarding: onboarding)

    if items.count > held {
      words = ""
    }

    return taken
  }

  private func take(
    _ edit: TextEdit, limit: Int, isGuest: Bool, atUploadsLimit: Bool, language: String?,
    onboarding: OnboardingStore
  ) -> Bool {
    switch PastedMaterial(edit, limit: limit) {
    case .inline:
      return false
    case .link(let url) where !isGuest && atUploadsLimit:
      // At the uploads limit a link that fits stays as words, since the limit is already on
      // screen; one that doesn't is held as text rather than cut.
      return PastedMaterial.fits(edit, limit: limit) ? false : holdText(url, isGuest: isGuest)
    case .link(let url):
      guard hasRoom else {
        return false
      }

      if isGuest {
        hold(BoxMaterial(kind: .link, value: url))
        showsSignUp = true
      } else {
        add(BoxMaterial(kind: .link, value: url, isAdding: true)) {
          try await onboarding.attach(.link(url, language: language))
        }
      }

      return true
    case .text(let text):
      return holdText(text, isGuest: isGuest)
    }
  }

  /// Words that fit as one more piece, or a piece the goal wasn't sent with.
  var canSendMaterial: Bool {
    words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
      ? items.contains { $0.kind != .sent } : hasRoom
  }

  /// Sends a box whose words are one more piece of its material.
  func sendMaterial(onboarding: OnboardingStore, submit: @escaping @MainActor () -> Void) {
    guard canSendMaterial, !isSending else { return }
    holdWords()
    send(onboarding: onboarding) { _ in submit() }
  }

  private func holdWords() {
    let text = words.trimmingCharacters(in: .whitespacesAndNewlines)
    if !text.isEmpty, hasRoom, holdText(text, isGuest: false) {
      words = ""
    }
  }

  private func holdText(_ text: String, isGuest: Bool) -> Bool {
    failure = nil

    guard text.utf16.count <= PastedMaterial.maxTextLength else {
      failure = .line(
        LocalizedStringResource(
          "This text is too long to add. Save it as a file and attach that instead.",
          table: "Onboarding",
          comment:
            "Under the goal box when the learner pasted more text than can be read; nothing was added"
        ), isFailure: false)
      return true
    }

    guard hasRoom else {
      if let full = fullLine {
        announcePolitely(String(localized: full))
      }
      return true
    }

    hold(BoxMaterial(kind: .text, value: text))

    if isGuest {
      showsSignUp = true
    }

    return true
  }

  /// A file, a photo or a link, added as it comes in: its chip reads until it's added, and a
  /// failure takes the chip away and says why.
  func add(_ item: BoxMaterial, read: @escaping () async throws -> AttachedSource) {
    guard hasRoom else {
      return
    }

    failure = nil
    items.append(item)
    let visit = self.visit

    if item.takesUpload {
      pendingUploads += 1
    }

    adding[item.id] = Task {
      defer {
        if item.takesUpload {
          pendingUploads -= 1
        }
      }

      do {
        let source = try await read()
        added(item, source)
      } catch {
        failed(item, error, visit: visit)
      }
    }
  }

  /// Focus goes to the paperclip, or to the words where it isn't. What adding said goes with it.
  func remove(_ id: String) {
    items.removeAll { $0.id == id }
    adding[id] = nil
    failure = nil
    focus = .paperclip

    if openedID == id {
      openedID = nil
    }
  }

  /// Sends once every piece is added: a file still being added is waited for, held text is added
  /// now, material added meanwhile too, and the words go only once all of it is in. A failure says why and sends nothing, and so
  /// does a send left with no material and no words. `wordsAreMaterial` sends typed words as text,
  /// for an answer to an ask.
  func send(
    words typed: String = "", wordsAreMaterial: Bool = false,
    language: String? = nil, onboarding: OnboardingStore,
    submit: @escaping @MainActor ([AttachedSource]) async throws -> Void
  ) {
    guard !isSending else {
      return
    }

    isSending = true
    failure = nil
    let visit = self.visit

    sending = Task { [weak self] in
      guard let self else {
        return
      }

      var attaching: BoxMaterial.Kind?
      // A guest's held text past their bounds stays as its chip, which says why, and the box isn't
      // sent: the next send goes without it.
      var refused = false

      do {
        // Material added while the send waits goes with it too, so the wait goes round until
        // nothing is left being added or held.
        while true {
          if let task = adding.values.first {
            await task.value
            continue
          }

          // Left while it waited: the box now belongs to the next visit's send.
          guard visit == self.visit else {
            return
          }

          guard failure == nil else {
            isSending = false
            return
          }

          guard let item = items.first(where: \.isHeld) else {
            break
          }

          attaching = item.kind

          do {
            let source = try await onboarding.attach(item.input(language: language))
            items.update(item.id) { $0.source = source }
          } catch OnboardingError.guestMaterialBound(let bound, _) {
            items.update(item.id) { $0.overBound = bound }
            refused = true
          } catch {
            // Removed while it was added: it neither goes with the goal nor holds it up.
            if holds(item.id) {
              throw error
            }
          }
        }

        guard !refused else {
          isSending = false
          return
        }

        attaching = .text

        var sources = items.compactMap(\.source)
        let words = typed.trimmingCharacters(in: .whitespacesAndNewlines)

        if wordsAreMaterial, sources.isEmpty, !words.isEmpty {
          sources = [try await onboarding.attach(.text(words, language: language))]
        }

        guard visit == self.visit else {
          return
        }

        // Everything sent was taken out while it waited, and no words go with it: nothing is left
        // to send.
        if !sources.isEmpty || !words.isEmpty {
          try await submit(sources)
        }
      } catch is CancellationError {
      } catch {
        if visit == self.visit {
          failure = MaterialFailure(error) { MaterialComposer.message(for: $0, adding: attaching) }
        }
      }

      if visit == self.visit {
        isSending = false
      }
    }
  }

  /// What was added stays, and a file still being added still lands in its chip; what was said,
  /// a send waiting and the sign-up prompt go.
  func leave() {
    visit += 1
    sending?.cancel()
    sending = nil
    isSending = false
    failure = nil
    showsSignUp = false
  }

  /// A new read of the allowance counts what landed, so what this box started counts from there.
  func allowanceRead() {
    uploadedSources.removeAll()
  }

  func clear() {
    items = []
    words = ""
    failure = nil
  }

  /// Why the paperclip is off once the goal holds all the material it can use.
  var fullLine: LocalizedStringResource? {
    hasRoom || capacity < AttachedSource.maxPerGoal
      ? nil
      : LocalizedStringResource(
        "\(AttachedSource.maxPerGoal) is the most for one goal. Remove one to add another.",
        table: "Onboarding",
        comment:
          "Under the goal box when it holds as much material as a goal can use, so the paperclip is off. {count} is that limit, like 5; it counts files, photos, links and texts together."
      )
  }

  private func holds(_ id: String) -> Bool {
    items.contains { $0.id == id }
  }

  private func hold(_ item: BoxMaterial) {
    failure = nil
    items.append(item)
    announce(item)
  }

  private func added(_ item: BoxMaterial, _ source: AttachedSource) {
    let id = item.id
    adding[id] = nil

    if item.takesUpload, !items.sourceIDs.contains(source.id) {
      uploadedSources.insert(source.id)
    }

    guard let index = items.firstIndex(where: { $0.id == id }) else {
      return
    }

    items[index].source = source
    items[index].isAdding = false
    announce(items[index])
  }

  /// Material the learner removed says nothing, so it can't hold up a send or show a line. A
  /// guest's past their bounds stays as its chip, which says why.
  private func failed(_ item: BoxMaterial, _ error: Error, visit: Int) {
    adding[item.id] = nil

    guard items.contains(where: { $0.id == item.id }) else {
      return
    }

    if case .guestMaterialBound(let bound, let title) = error as? OnboardingError {
      items.update(item.id) {
        $0.isAdding = false
        $0.overBound = bound
        $0.value = $0.value.nonEmpty ?? title ?? ""
      }
      return
    }

    items.removeAll { $0.id == item.id }

    if visit == self.visit, !(error is CancellationError) {
      failure = MaterialFailure(error) { MaterialComposer.message(for: $0, adding: item.kind) }
    }
  }

  /// Main's keyed status, so a second “Your text” is read too.
  private func announce(_ item: BoxMaterial) {
    announcePolitely(
      String(
        localized: LocalizedStringResource(
          "Added to your material: \(item.title)", table: "Onboarding",
          comment:
            "Read by screen readers once material is added. {title} is a file's name, a link or “Your text”."
        )))
  }
}

extension MaterialComposer {
  /// A link the API can't read is a page with nothing on it to read, not a file of the wrong kind.
  nonisolated static func message(
    for error: Error, adding kind: BoxMaterial.Kind? = nil
  ) -> LocalizedStringResource {
    switch error as? OnboardingError {
    case .slowDown:
      LocalizedStringResource(
        "You’re adding material quickly. Try again in a few minutes.", table: "Onboarding",
        comment: "Material is added too quickly")
    case .unsupported where kind == .link:
      LocalizedStringResource(
        "We couldn’t read that page. Try another link or paste its text.", table: "Onboarding",
        comment:
          "When a link the learner added leads to a page with nothing we can read on it. Nothing was added."
      )
    case .unsupported:
      LocalizedStringResource(
        "We can’t read this file. Try a PDF, a photo, Word, PowerPoint or text.",
        table: "Onboarding", comment: "A file of a kind that can't be read")
    case .signUpRequired:
      LocalizedStringResource(
        "Create an account to add your own material.", table: "Onboarding",
        comment: "Only accounts add material")
    case .unreadable(let title):
      .unreadableMaterial(title: title)
    case .alreadyRead:
      LocalizedStringResource(
        "We already read this document. Upload a different one.", table: "Onboarding",
        comment: "The learner sent again a document research already read for an earlier ask")
    default:
      LocalizedStringResource(
        "We couldn’t add that. Try again in a moment.", table: "Onboarding",
        comment: "Adding material failed")
    }
  }
}

extension AttachedSource {
  /// Core's `MAX_GOAL_SOURCES`: a goal is sent with this many at most.
  static let maxPerGoal = 5

  nonisolated static var untitled: String {
    String(localized: "Your text", table: "Onboarding", comment: "Pasted material without a title")
  }

  /// Pasted text has no title, so it's named as its chip is.
  var shownTitle: String {
    title.flatMap(\.nonEmpty) ?? Self.untitled
  }
}

extension [BoxMaterial] {
  var sourceIDs: [String] { compactMap { $0.source?.id } }

  /// Marks the sources a goal found gone, by id, for the learner to remove.
  func marking(unavailable ids: [String]) -> [BoxMaterial] {
    map { item in
      var item = item
      let isUnavailable = item.source.map { ids.contains($0.id) } ?? false
      item.source?.isUnavailable = isUnavailable
      return item
    }
  }

  mutating func update(_ id: String, _ change: (inout BoxMaterial) -> Void) {
    if let index = firstIndex(where: { $0.id == id }) {
      change(&self[index])
    }
  }
}

extension String {
  fileprivate var nonEmpty: String? { isEmpty ? nil : self }
}
