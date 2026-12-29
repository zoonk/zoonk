import PhotosUI
import SwiftUI
import UniformTypeIdentifiers

enum MaterialIntent: Hashable {
  case exam
  case understand
  case questions
}

/// What a send in a `MaterialBox` calls to put the caret in its words.
struct FocusesBoxWords {
  let focus: () -> Void

  func callAsFunction() {
    focus()
  }
}

extension EnvironmentValues {
  @Entry var focusesBoxWords: FocusesBoxWords?
}

/// Main's composer: the words, then the material as chips under them, then the paperclip and the
/// send. A long paste or a lone link becomes a chip instead of words, and a pasted or dropped file
/// or photo is added. With room for one piece, as an answer to an ask, the words give way to its
/// chip.
struct MaterialBox<Send: View>: View {
  @Binding var words: String
  /// Without one, the box takes only words.
  let composer: MaterialComposer?
  /// The language added material is read in, where the box's own isn't the app's.
  var language: String?
  /// Before the words, as "I want to".
  var lead: Text?
  var prompt: Text?
  let label: Text
  var limit = SentGoal.promptLimit
  /// The goal box's words are its lead; a card's box takes the card's body.
  var style = TypeStyle.lead
  var returnKey = UIReturnKeyType.go
  var uploadLabel: Text?
  var picker: Binding<MaterialPick?>?
  /// The screen's main action opens the ways to attach while the box holds nothing, so the
  /// paperclip only adds more.
  var attachesFromBar = false
  var isFinder = false
  /// While a goal waits on its material, the words it went with can't change under it.
  var isReadOnly = false
  /// Without a composer: takes a paste elsewhere, as a box that carries it to Start.
  var carries: ((TextEdit) -> Bool)?
  let onSubmit: () -> Void
  @ViewBuilder let send: Send

  @Environment(OnboardingStore.self) private var onboarding
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings
  @Environment(\.dynamicTypeSize) private var dynamicTypeSize
  @Environment(\.legibilityWeight) private var legibility
  @State private var isFocused = false
  @FocusState private var keyboard: Control?
  @AccessibilityFocusState private var voiceOver: Control?

  private enum Control { case paperclip, send, words }

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if showsWords {
        // Tops rather than first baselines, as the field reports no baseline of its own. Both are
        // the same role, so their first lines still share a baseline.
        let font = style.uiFont(dynamicTypeSize, legibility: legibility)
        let space = (" " as NSString).size(withAttributes: [.font: font]).width
        AccessibilityStack(alignment: .top, spacing: space, stackedSpacing: 8) {
          if let lead {
            // On one line, as main's, so a longer lead ("Um mapa mental sobre") doesn't wrap
            // beside the words; they take the room left.
            lead
              .typeStyle(.lead.weight(.medium))
              .foregroundStyle(Color(.foreground))
              .layoutPriority(1)
              .accessibilityHidden(true)
              .onTapGesture { isFocused = true }
          }

          HStack(spacing: 8) {
            if isFinder {
              Image(systemName: "magnifyingglass").foregroundStyle(.mutedForeground)
                .accessibilityHidden(true)
            }
            wordsField
              .frame(minHeight: hasControls ? nil : 48, alignment: .top)
              .background {
                Color.clear
                  .contentShape(.rect)
                  .onTapGesture { isFocused = true }
              }
            if isFinder, let composer, showsPaperclip(composer) { paperclip(composer) }
          }
        }
        // Main's goal box gives its words a control's room above them, so they sit as far under
        // the top edge as the paperclip sits over the bottom one.
        .padding(.top, lead == nil ? 0 : 10)
      }

      if let composer, !composer.items.isEmpty {
        MaterialChips(composer: composer)
      }

      if hasControls
        && (!isFinder || composer?.items.isEmpty == false
          || !words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
      {
        HStack(alignment: .bottom, spacing: 4) {
          if !isFinder, uploadLabel == nil, let composer, showsPaperclip(composer) {
            paperclip(composer)
          }

          Spacer(minLength: 0)

          if let uploadLabel, let composer, showsPaperclip(composer),
            words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
          {
            MaterialPaperclip(
              composer: composer, language: language, label: uploadLabel, picker: picker
            )
            .mainActionUnlessBarHoldsOne()
            .focused($keyboard, equals: .paperclip)
            .accessibilityFocused($voiceOver, equals: .paperclip)
          } else {
            send
              .focused($keyboard, equals: .send)
              .accessibilityFocused($voiceOver, equals: .send)
              .environment(\.focusesBoxWords, FocusesBoxWords { isFocused = true })
          }
        }
      }
    }
    .padding(.horizontal, 12).padding(.vertical, isFinder ? 4 : 12)
    .inputPanel(isFocused: isFocused)
    .modifier(RevealFocusedField(isFocused: isFinder && isFocused, anchor: .top))
    .countsAsUnsentWork(!words.isEmpty || composer?.items.isEmpty == false)
    // What's left of the uploads shows under the box and takes the paperclip away at none, on
    // every screen the box is on.
    .loads(
      composer != nil && learner.canAttachMaterial ? [settings.allowance] : [], refreshable: false
    )
    .onChange(of: settings.allowance.revision) {
      composer?.allowanceRead()
    }
    .onDrop(of: MaterialDrop.types, isTargeted: nil) { providers in
      guard let composer else {
        return false
      }

      return MaterialDrop.take(
        providers, into: composer, language: language, canAttach: canAttach,
        isGuest: !learner.canAttachMaterial, atLimit: atUploadsLimit, onboarding: onboarding)
    }
    .onChange(of: composer?.items.count ?? 0) { previous, count in
      guard count > previous, let composer, composer.capacity > 1, !isFocused else { return }
      if composer.hasRoom, showsPaperclip(composer) {
        keyboard = .paperclip
        voiceOver = .paperclip
      } else {
        keyboard = .send
        voiceOver = .send
      }
    }
    .onChange(of: showsWords) { _, shows in
      // The words gave way to a chip: nothing in the box is typed in.
      if !shows {
        isFocused = false
        keyboard = .send
        voiceOver = .send
      } else if composer?.failure != nil {
        isFocused = true
        voiceOver = .words
      }
    }
    .onChange(of: composer?.focus, initial: true) { _, focus in
      guard let composer, let focus else {
        return
      }

      composer.focus = nil

      if focus == .paperclip, composer.capacity > 1, showsPaperclip(composer) {
        keyboard = .paperclip
        voiceOver = .paperclip
      } else {
        isFocused = true
        voiceOver = .words
      }
    }
    .presentsSheet(item: opened) { item in
      MaterialTextSheet(item: item, fits: fits(item)) {
        let separator = words.isEmpty ? "" : " "
        // Set from outside, the words put the caret after the text put back.
        words += separator + item.value
        composer?.remove(item.id)
        composer?.focus = .words
      } remove: {
        composer?.remove(item.id)
      }
    }
  }

  private var documentPrompt: Text {
    if atUploadsLimit {
      Text(AttachedSource.untitled)
    } else {
      Text(
        "Paste the text, or attach a file", tableName: "Today",
        comment: "Placeholder for adding or replacing a goal's material")
    }
  }

  private func paperclip(_ composer: MaterialComposer) -> some View {
    MaterialPaperclip(composer: composer, language: language, picker: picker)
      .buttonStyle(.borderless)
      .focused($keyboard, equals: .paperclip)
      .accessibilityFocused($voiceOver, equals: .paperclip)
  }
  private var wordsField: some View {
    MultilineTextField(
      text: $words, limit: limit, lines: 1...6, prompt: prompt ?? documentPrompt, label: label,
      isFocused: $isFocused, returnKey: returnKey, isReadOnly: isReadOnly, paste: takes,
      pasteImages: takesImages, onSubmit: onSubmit
    )
    .environment(\.typeStyle, style)
    .accessibilityFocused($voiceOver, equals: .words)
  }

  /// Main's empty words are 48pt tall, which a row of controls under them makes up for elsewhere.
  private var hasControls: Bool {
    !attachesFromBar || composer?.items.isEmpty == false || composer?.canSendMaterial == true
  }

  /// The words give way to the one piece a box with room for one holds.
  private var showsWords: Bool {
    guard let composer, composer.capacity == 1 else {
      return true
    }

    return composer.items.isEmpty
  }

  /// At the uploads limit it leaves the box, and so does a box with room for one once that one is
  /// in it; a goal at the most it holds keeps it, off, with the line that says why.
  private func showsPaperclip(_ composer: MaterialComposer) -> Bool {
    !atUploadsLimit && (composer.capacity > 1 || composer.hasRoom)
      && hasControls
  }

  /// An account adds material; a guest only in a box that takes theirs, as a free tool's.
  private var canAttach: Bool {
    learner.canAttachMaterial || composer?.guestsAttach == true
  }

  private var atUploadsLimit: Bool {
    learner.atUploadsLimit(for: composer, allowance: settings.allowance.value)
  }

  private func takes(_ edit: TextEdit) -> Bool {
    guard let composer else {
      return carries?(edit) ?? false
    }

    // A box with room for one is an answer to an ask, whose words are the material.
    return composer.paste(
      edit, limit: limit, isGuest: !canAttach, atUploadsLimit: atUploadsLimit,
      language: language, wordsAreMaterial: composer.capacity == 1, onboarding: onboarding)
  }

  /// A pasted photo is added as a dropped one is.
  private var takesImages: (([NSItemProvider]) -> Bool)? {
    guard let composer else {
      return nil
    }

    return { [onboarding, canAttach, learner, language, atUploadsLimit] providers in
      MaterialDrop.take(
        providers, into: composer, language: language, canAttach: canAttach,
        isGuest: !learner.canAttachMaterial, atLimit: atUploadsLimit, onboarding: onboarding)
    }
  }

  private var opened: Binding<BoxMaterial?> {
    Binding {
      composer?.opened
    } set: { item in
      composer?.openedID = item?.id
    }
  }

  /// Put back only while the words and the text fit the words' limit together, and never into
  /// words a goal waiting on its material already took.
  private func fits(_ item: BoxMaterial) -> Bool {
    guard composer?.isSending != true else {
      return false
    }

    let separator = words.isEmpty ? 0 : 1
    return words.utf16.count + separator + item.value.utf16.count <= limit
  }
}

/// The material in a composer, as main's chips: a mark for its kind, its name and ✕. Pasted text
/// opens to be read, put back or removed.
struct MaterialChips: View {
  let composer: MaterialComposer
  /// Read only, as the choice of what to do with it shows it.
  var removable = true

  @Environment(OnboardingStore.self) private var onboarding
  @Environment(\.scenePhase) private var scenePhase

  var body: some View {
    FlowLayout {
      ForEach(composer.items) { item in
        MaterialChip(
          item: item,
          open: removable && item.kind == .text ? { composer.openedID = item.id } : nil,
          remove: removable ? { composer.remove(item.id) } : nil)
      }
    }
    // Read only: a file still being read is followed until it's read, while its chip shows, and
    // checked again as soon as the learner comes back to it.
    .task(id: scenePhase == .active ? reading : []) {
      await follow(scenePhase == .active ? reading : [])
    }
  }

  private var reading: [String] {
    composer.items.compactMap(\.source)
      .filter { $0.readStatus == .reading && !$0.isUnavailable }
      .map(\.id)
  }

  private func follow(_ ids: [String]) async {
    while !ids.isEmpty {
      for id in ids {
        do {
          let status = try await onboarding.readStatus(sourceID: id)

          if status != .reading {
            composer.items.update(sourceID: id) { $0.readStatus = status }
          }
        } catch APIError.notFound {
          composer.items.update(sourceID: id) { $0.isUnavailable = true }
        } catch {
          // Asked again on the next beat.
        }
      }

      do {
        try await Task.sleep(for: .seconds(3))
      } catch {
        return
      }
    }
  }
}

/// One piece of material: its kind's mark (a photo's own picture), its name and ✕. One being
/// added or read shows a spinner in its mark's place; one with nothing to read, or a goal found
/// gone, takes main's soft error look.
private struct MaterialChip: View {
  let item: BoxMaterial
  var open: (() -> Void)?
  var remove: (() -> Void)?

  @ScaledMetric(relativeTo: .body) private var markSize = 16

  var body: some View {
    HStack(spacing: 6) {
      if let open {
        Button(action: open) {
          name
        }
        .buttonStyle(.plain)
        .accessibilityHint(
          Text(
            "Opens your text", tableName: "Onboarding",
            comment: "VoiceOver hint on a chip of pasted text in the goal box"))
      } else {
        name
      }

      if let remove {
        Button(action: remove) {
          Image(systemName: "xmark")
            .frame(minWidth: 44, minHeight: 44)
            .contentShape(.rect)
            .accessibilityLabel(Text("Remove \(item.title)", tableName: "Onboarding"))
        }
        .buttonStyle(.plain)
        // Laid out as main's 28pt button, so the chip is main's height; its 44pt target reaches past
        // the chip.
        .padding(-8)
      }
    }
    .typeStyle(.body)
    .foregroundStyle(isAlert ? .destructiveText : Color(.foreground))
    .padding(.leading, 12)
    .padding(.trailing, remove == nil ? 12 : 4)
    .padding(.vertical, remove == nil ? 6 : 4)
    .background(
      isAlert ? Color.destructiveSoft : Color(.muted),
      in: .rect(cornerRadius: Radius.md))
  }

  private var name: some View {
    HStack(spacing: 6) {
      mark
        // The spinner takes the mark's place and size, so the chip doesn't move as it's read.
        .opacity(isBusy ? 0 : 1)
        .overlay {
          if isBusy {
            ProgressView()
              .controlSize(.mini)
          }
        }
        .accessibilityHidden(true)

      if let bound = item.overBound {
        // What it's past goes beside the name while four marks' width of the name still fits, and
        // under it once it doesn't, as at large text sizes.
        ViewThatFits(in: .horizontal) {
          refused(bound)
          refused(bound, nameWidth: markSize * 4)

          VStack(alignment: .leading, spacing: 0) {
            title
            Self.boundWords(bound)
              .fontWeight(.medium)
              .fixedSize(horizontal: false, vertical: true)
          }
        }
      } else {
        title
      }
    }
    .contentShape(.rect)
  }

  private var title: some View {
    Text(item.title)
      .lineLimit(1)
      .accessibilityValue(status ?? Text(verbatim: ""), isEnabled: status != nil)
  }

  /// One line, which fits where `nameWidth` of the name does; the name still takes the room it has.
  private func refused(_ bound: GuestMaterialBound, nameWidth: CGFloat? = nil) -> some View {
    HStack(spacing: 6) {
      title
        .frame(idealWidth: nameWidth)
      Text(verbatim: "·")
        .accessibilityHidden(true)
      Self.boundWords(bound)
        .fontWeight(.medium)
        .fixedSize()
    }
  }

  /// Main's few words on a guest's material refused whole: what it's past.
  private static func boundWords(_ bound: GuestMaterialBound) -> Text {
    switch bound {
    case .pages:
      Text(
        "More than one page", tableName: "Onboarding",
        comment:
          "On the chip of a file a visitor without an account attached, which wasn't added: it has more than one page, the most a visitor can add."
      )
    case .characters:
      Text(
        "Too much text", tableName: "Onboarding",
        comment:
          "On the chip of a file or pasted text a visitor without an account attached, which wasn't added: it has more text than a visitor can add."
      )
    case .size:
      Text(
        "Over 5 MB", tableName: "Onboarding",
        comment:
          "On the chip of a file a visitor without an account attached, which wasn't added: it's bigger than 5 MB, the most a visitor can add."
      )
    }
  }

  @ViewBuilder private var mark: some View {
    if !isAlert, item.kind == .photo, let thumbnail = item.thumbnail,
      let image = UIImage(data: thumbnail)
    {
      Image(uiImage: image)
        .resizable()
        .scaledToFill()
        .frame(width: markSize, height: markSize)
        .clipShape(.rect(cornerRadius: Radius.sm))
    } else {
      Image(systemName: symbol)
        .frame(width: markSize, height: markSize)
    }
  }

  private var symbol: String {
    if isAlert {
      return "exclamationmark.circle"
    }

    return switch item.kind {
    case .file, .sent: "doc.text"
    case .photo: "photo"
    case .link: "link"
    case .text: "text.pad.header"
    }
  }

  private var isBusy: Bool {
    item.isAdding || (item.source?.readStatus == .reading && item.source?.isUnavailable == false)
  }

  /// Gone, refused or with nothing to read on it, it takes main's soft error look.
  private var isAlert: Bool {
    item.overBound != nil
      || (item.source.map { $0.isUnavailable || $0.readStatus == .unreadable } ?? false)
  }

  private var status: Text? {
    if item.overBound != nil {
      return nil
    }

    if item.source?.isUnavailable == true {
      return Text(
        "Can’t be read anymore", tableName: "Onboarding",
        comment:
          "Read by screen readers after the name of an attached file that's gone, so it must be added again."
      )
    }

    if item.source?.readStatus == .unreadable {
      return Text(
        "Nothing on it could be read", tableName: "Onboarding",
        comment:
          "Read by screen readers after the name of an attached file, like a blurry photo of notes, where nothing could be read."
      )
    }

    return isBusy
      ? Text(
        "Being read", tableName: "Onboarding",
        comment:
          "Read by screen readers after the name of an attached file, like a photo of notes, while it's still being read."
      )
      : nil
  }
}

/// Main's paperclip: for an account, the ways to add a photo or a file; for a guest, how to get
/// an account.
struct MaterialPaperclip: View {
  let composer: MaterialComposer
  let language: String?
  var label: Text?
  var picker: Binding<MaterialPick?>?

  @Environment(LearnerSummaryStore.self) private var learner

  var body: some View {
    if let picker {
      menu(picker)
    } else {
      MaterialPicker(composer: composer, language: language) { menu($0) }
    }
  }

  private func menu(_ way: Binding<MaterialPick?>) -> some View {
    Group {
      if learner.canAttachMaterial || composer.guestsAttach {
        Menu {
          if UIImagePickerController.isSourceTypeAvailable(.camera) {
            Button {
              way.wrappedValue = .camera
            } label: {
              Label {
                Text(
                  "Take Photo", tableName: "Onboarding",
                  comment: "In the goal box's paperclip menu: takes a photo to add as material")
              } icon: {
                Image(systemName: "camera")
              }
            }
          }

          Button {
            way.wrappedValue = .photos
          } label: {
            Label {
              Text(
                "Photo Library", tableName: "Onboarding",
                comment: "In the goal box's paperclip menu: picks photos to add as material")
            } icon: {
              Image(systemName: "photo.on.rectangle")
            }
          }

          Button {
            way.wrappedValue = .files
          } label: {
            Label {
              Text(
                "Choose File", tableName: "Onboarding",
                comment:
                  "In the goal box's paperclip menu: picks a file, like a PDF, to add as material")
            } icon: {
              Image(systemName: "folder")
            }
          }
        } label: {
          if let label { label } else { Paperclip() }
        }
      } else {
        Button {
          composer.showsSignUp.toggle()
        } label: {
          if let label { label } else { Paperclip() }
        }
      }
    }
    // Only the paperclip, not the box's row it's in, opens it.
    .menuStyle(.button)
    .disabled(!composer.hasRoom)
  }
}

enum MaterialPick {
  case camera
  case photos
  case files
}

struct MaterialPicker<Content: View>: View {
  let composer: MaterialComposer
  let language: String?
  @ViewBuilder let content: (Binding<MaterialPick?>) -> Content

  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(OnboardingStore.self) private var onboarding
  @State private var way: MaterialPick?
  @State private var pickedPhotos: [PhotosPickerItem] = []

  var body: some View {
    content($way)
      .fileImporter(
        isPresented: isChoosing(.files), allowedContentTypes: OnboardingAPI.uploadTypes,
        allowsMultipleSelection: true
      ) { result in
        if case .success(let files) = result {
          for file in files.prefix(room) {
            addFile(file, scoped: true)
          }
        }
      }
      .photosPicker(
        isPresented: isChoosing(.photos), selection: $pickedPhotos, maxSelectionCount: max(1, room),
        matching: .images
      )
      .onChange(of: pickedPhotos) { _, picked in
        guard !picked.isEmpty else {
          return
        }

        pickedPhotos = []

        for photo in picked.prefix(room) {
          addPhoto {
            try await photo.loadTransferable(type: PickedImage.self)
          }
        }
      }
      .presentsCover(isPresented: isChoosing(.camera)) {
        CameraPicker { image in
          addPhoto(named: "Photo.jpg") { PickedImage(image: image) }
        }
        .ignoresSafeArea()
      }
  }

  private var room: Int { max(0, composer.capacity - composer.items.count) }

  private func isChoosing(_ chosen: MaterialPick) -> Binding<Bool> {
    Binding {
      way == chosen
    } set: { isOn in
      if !isOn, way == chosen {
        way = nil
      }
    }
  }

  private func addFile(_ file: URL, scoped: Bool) {
    let isGuest = !learner.canAttachMaterial

    composer.add(BoxMaterial(kind: .file, value: file.lastPathComponent, isAdding: true)) {
      [onboarding, language] in
      let isScoped = scoped && file.startAccessingSecurityScopedResource()
      defer {
        if isScoped {
          file.stopAccessingSecurityScopedResource()
        }
      }

      try GuestMaterialBound.checkSize(of: file, isGuest: isGuest)
      return try await onboarding.attachFile(file, language: language)
    }
  }

  private func addPhoto(
    named name: String = "", load: @escaping () async throws -> PickedImage?
  ) {
    MaterialPhoto.add(
      name: name, to: composer, language: language, onboarding: onboarding, load: load)
  }
}

/// Its muted ink overrides the borderless style's disabled look, so it fades as ghost buttons do.
private struct Paperclip: View {
  @Environment(\.isEnabled) private var isEnabled

  var body: some View {
    Label {
      Text(
        "Add a file or a photo", tableName: "Onboarding",
        comment: "The goal box's paperclip: opens the ways to add a photo or a file to a goal")
    } icon: {
      Image(systemName: "paperclip")
    }
    .labelStyle(.iconOnly)
    .foregroundStyle(.mutedForeground)
    .opacity(isEnabled ? 1 : 0.5)
    .frame(minWidth: 44, minHeight: 44, alignment: .leading)
    .contentShape(.rect)
  }
}

/// A photo from the library, the camera or a drop, as the uploads route reads one.
struct PickedImage: Transferable {
  /// The library's own name for it, without its extension, where it gives one.
  var name = ""
  let image: UIImage

  static var transferRepresentation: some TransferRepresentation {
    FileRepresentation(importedContentType: .image) { received in
      let data = try Data(contentsOf: received.file)

      guard let image = UIImage(data: data) else {
        throw CocoaError(.fileReadCorruptFile)
      }

      return PickedImage(
        name: received.file.deletingPathExtension().lastPathComponent, image: image)
    }
  }
}

enum MaterialPhoto {
  /// The long side a photo is sent at: past it a page reads no better, and the upload takes longer.
  nonisolated static let longSide: CGFloat = 2_048

  @MainActor
  static func add(
    name: String, to composer: MaterialComposer, language: String?,
    onboarding: OnboardingStore, load: @escaping () async throws -> PickedImage?
  ) {
    let item = BoxMaterial(kind: .photo, value: name, isAdding: true)

    composer.add(item) {
      guard let picked = try await load() else {
        throw CocoaError(.fileReadUnknown)
      }

      let named = picked.name.isEmpty ? (name.isEmpty ? "Photo.jpg" : name) : "\(picked.name).jpg"
      let prepared = try await Task.detached { try prepare(picked.image, named: named) }.value
      composer.items.update(item.id) {
        $0.value = named
        $0.thumbnail = prepared.thumbnail
      }

      return try await onboarding.attachFile(prepared.file, language: language)
    }
  }

  /// A JPEG at most `longSide` on its long side, and its chip's small picture.
  nonisolated static func prepare(
    _ image: UIImage, named name: String, longSide: CGFloat = MaterialPhoto.longSide
  ) throws -> (
    file: URL, thumbnail: Data?
  ) {
    let size = image.size
    let scale = min(1, longSide / max(size.width, size.height, 1))

    guard
      let data = redrawn(image, to: CGSize(width: size.width * scale, height: size.height * scale))
        .jpegData(compressionQuality: 0.8)
    else {
      throw CocoaError(.fileWriteUnknown)
    }

    let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
    try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let file = folder.appending(path: MaterialDrop.fileName(name) ?? "Photo.jpg")
    try data.write(to: file)

    let side: CGFloat = 96
    let thumbScale = side / max(min(size.width, size.height), 1)
    let thumbnail = redrawn(
      image, to: CGSize(width: size.width * thumbScale, height: size.height * thumbScale))

    return (file, thumbnail.jpegData(compressionQuality: 0.7))
  }

  /// Drawn upright at `size` points, one pixel each.
  nonisolated private static func redrawn(_ image: UIImage, to size: CGSize) -> UIImage {
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    format.opaque = true

    return UIGraphicsImageRenderer(size: size, format: format).image { _ in
      image.draw(in: CGRect(origin: .zero, size: size))
    }
  }
}

/// What a box takes dropped on it, on iPad: photos and the files the uploads route reads.
private enum MaterialDrop {
  static let types: [UTType] = [.image] + OnboardingAPI.uploadTypes

  /// A name another app gave a file, as one file's name in a folder of ours: never a path.
  nonisolated static func fileName(_ name: String) -> String? {
    let last = name.split(separator: "/").last.map(String.init) ?? ""
    let trimmed = last.trimmingCharacters(in: .whitespacesAndNewlines)
    return trimmed.isEmpty || trimmed.allSatisfy({ $0 == "." }) ? nil : trimmed
  }

  @MainActor
  static func take(
    _ providers: [NSItemProvider], into composer: MaterialComposer,
    language: String?, canAttach: Bool, isGuest: Bool, atLimit: Bool,
    onboarding: OnboardingStore
  ) -> Bool {
    guard canAttach else {
      composer.showsSignUp = true
      return true
    }

    guard !atLimit, composer.hasRoom else {
      return false
    }

    for provider in providers.prefix(composer.capacity - composer.items.count) {
      let dropped = Dropped(provider: provider)

      if let type = OnboardingAPI.uploadTypes.first(where: {
        $0 != .jpeg && $0 != .png && $0 != .webP
          && provider.hasItemConformingToTypeIdentifier($0.identifier)
      }) {
        let item = BoxMaterial(kind: .file, value: dropped.name(as: type) ?? "", isAdding: true)

        composer.add(item) {
          let file = try await dropped.copy(as: type)
          // Named as it was copied, so the chip keeps that name once added.
          composer.items.update(item.id) { $0.value = file.lastPathComponent }
          try GuestMaterialBound.checkSize(of: file, isGuest: isGuest)
          return try await onboarding.attachFile(file, language: language)
        }
      } else if provider.hasItemConformingToTypeIdentifier(UTType.image.identifier) {
        MaterialPhoto.add(name: "", to: composer, language: language, onboarding: onboarding) {
          try await dropped.image()
        }
      }
    }

    return true
  }

  /// What was dropped, read off the main actor; the system's provider is safe to read from any.
  private struct Dropped: @unchecked Sendable {
    let provider: NSItemProvider

    func name(as type: UTType) -> String? {
      provider.suggestedName.flatMap {
        MaterialDrop.fileName("\($0).\(type.preferredFilenameExtension ?? "")")
      }
    }

    func image() async throws -> PickedImage {
      let suggested = provider.suggestedName ?? ""

      return try await withCheckedThrowingContinuation { continuation in
        _ = provider.loadTransferable(type: PickedImage.self) { result in
          continuation.resume(
            with: result.map { picked in
              var picked = picked
              picked.name = picked.name.isEmpty ? suggested : picked.name
              return picked
            })
        }
      }
    }

    /// The drop's file lives only while its handler runs, so it's copied first.
    func copy(as type: UTType) async throws -> URL {
      let name = name(as: type)

      return try await withCheckedThrowingContinuation { continuation in
        _ = provider.loadFileRepresentation(forTypeIdentifier: type.identifier) { url, error in
          guard let url else {
            continuation.resume(throwing: error ?? CocoaError(.fileReadUnknown))
            return
          }

          do {
            let folder = FileManager.default.temporaryDirectory.appending(path: UUID().uuidString)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            let copy = folder.appending(
              path: name ?? MaterialDrop.fileName(url.lastPathComponent) ?? UUID().uuidString)
            try FileManager.default.copyItem(at: url, to: copy)
            continuation.resume(returning: copy)
          } catch {
            continuation.resume(throwing: error)
          }
        }
      }
    }
  }
}

struct CameraPicker: UIViewControllerRepresentable {
  let onTaken: (UIImage) -> Void

  @Environment(\.dismiss) private var dismiss

  func makeUIViewController(context: Context) -> UIImagePickerController {
    let picker = UIImagePickerController()
    picker.sourceType = .camera
    picker.delegate = context.coordinator
    return picker
  }

  func updateUIViewController(_ picker: UIImagePickerController, context: Context) {}

  func makeCoordinator() -> Coordinator {
    Coordinator(onTaken: onTaken) { dismiss() }
  }

  final class Coordinator: NSObject, UIImagePickerControllerDelegate,
    UINavigationControllerDelegate
  {
    let onTaken: (UIImage) -> Void
    let close: () -> Void

    init(onTaken: @escaping (UIImage) -> Void, close: @escaping () -> Void) {
      self.onTaken = onTaken
      self.close = close
    }

    func imagePickerController(
      _ picker: UIImagePickerController,
      didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]
    ) {
      if let image = info[.originalImage] as? UIImage {
        onTaken(image)
      }

      close()
    }

    func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
      close()
    }
  }
}

/// A pasted text, whole, to read; put back in the words while they and it fit, or removed.
private struct MaterialTextSheet: View {
  let item: BoxMaterial
  let fits: Bool
  let putBack: () -> Void
  let remove: () -> Void

  @Environment(\.dismiss) private var dismiss

  var body: some View {
    DetailsSheet(title: Text(AttachedSource.untitled)) {
      Section {
        let notes = item.value.split(omittingEmptySubsequences: false, whereSeparator: \.isNewline)
        LazyVStack(alignment: .leading, spacing: 10) {
          ForEach(notes.indices, id: \.self) { index in
            Text(verbatim: String(notes[index]))
          }
        }
        .textSelection(.enabled)
      }
    } footer: {
      Button {
        remove()
        dismiss()
      } label: {
        Text(
          "Remove", tableName: "Onboarding",
          comment:
            "[material] On the sheet that shows a pasted text: takes it out of the goal's material."
        )
      }
      .buttonStyle(.outline)

      if fits {
        Button {
          putBack()
          dismiss()
        } label: {
          Text(
            "Put back in the box", tableName: "Onboarding",
            comment: "In the sheet of a pasted text: moves the text back into the goal box's words")
        }
        .buttonStyle(.mainAction)
      }
    }
  }
}

/// Under a composer: a guest's way to an account, the uploads left or their limit, the most a goal
/// holds, what adding failed with and what couldn't be read.
struct MaterialBoxNotes: View {
  let composer: MaterialComposer
  /// As on main, a box for material alone counts the uploads left before anything is in it.
  var isMaterialOnly = false
  var signsUpFromBar = false

  @Environment(\.legibilityWeight) private var legibility
  @Environment(AppRouter.self) private var router
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SettingsStore.self) private var settings

  var body: some View {
    if hasNotes {
      VStack(alignment: .leading, spacing: 12) {
        if showsSignUp {
          signUp
        }

        if overBound > 0 {
          overBoundNote
        }

        if let uploads = shownUploads {
          if let limit = uploads.limit {
            LimitNotice(
              limit: limit, kind: .uploads, allowance: uploads.allowance, mark: "paperclip")
          } else {
            UploadsLeft(allowance: uploads.allowance)
          }
        }

        if let full = composer.fullLine {
          Text(full)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
        }

        if let failure = composer.failure {
          MaterialFailureView(failure: failure, kind: .uploads)
        }

        if let unread = MaterialUnread.message(composer.items) {
          FailureLine(message: unread, reports: nil)
        }
      }
      .announcesStatus(composer.fullLine.map { String(localized: $0) })
      .layoutSectionText()
    }
  }

  private var hasNotes: Bool {
    showsSignUp || overBound > 0 || shownUploads != nil || composer.fullLine != nil
      || composer.failure != nil
      || MaterialUnread.message(composer.items) != nil
  }

  private var showsSignUp: Bool {
    !signsUpFromBar && Self.showsSignUp(composer, learner: learner)
  }

  /// A guest who reached for the paperclip, or holds material, in a box that doesn't take theirs.
  static func showsSignUp(_ composer: MaterialComposer, learner: LearnerSummaryStore) -> Bool {
    !learner.canAttachMaterial && !composer.guestsAttach
      && (composer.showsSignUp || !composer.items.isEmpty)
  }

  /// A guest's material refused whole: an account takes it, and the words they typed stay.
  private var overBound: Int {
    composer.items.count { $0.overBound != nil }
  }

  /// From three left once a file or a link is in the box, and their limit at none.
  private var shownUploads: (allowance: Allowance, limit: HelpLimit?)? {
    if case .notice = composer.failure { return nil }
    guard learner.canAttachMaterial,
      let uploads = composer.shownUploads(settings.allowance.value)
    else {
      return nil
    }

    let usesUploads = isMaterialOnly || composer.items.contains(where: \.takesUpload)
    return uploads.limit != nil || usesUploads ? uploads : nil
  }

  /// One sentence, whose bold words read as main's link: the whole line opens sign-up.
  private var signUp: some View {
    Button {
      router.present(.signIn)
    } label: {
      Text(
        Self.linked(Self.signUpLine(holding: !composer.items.isEmpty)), strong: .medium,
        legibility: legibility
      )
      .typeStyle(.body)
      .foregroundStyle(.mutedForeground)
      .multilineTextAlignment(.leading)
    }
    .buttonStyle(.plain)
  }

  /// Main's two sentences under a guest's material past their bounds, as one file or several:
  /// the link, then what an account does with it.
  private var overBoundNote: some View {
    SentenceWithAction(
      AttributedString(
        localized: overBound == 1
          ? LocalizedStringResource(
            "to add it.", table: "Onboarding",
            comment:
              "After the link “Create a free account”, under material a visitor without one added to the box (a file, a photo or pasted text) that's past what a visitor can add: more than one page, too much text or too big. “It” is that material, whatever its kind, so never call it a file."
          )
          : LocalizedStringResource(
            "to add them.", table: "Onboarding",
            comment:
              "After the link “Create a free account”, under pieces of material a visitor without one added to the box (files, photos or pasted text) that are past what a visitor can add: more than one page, too much text or too big. “Them” are those pieces, whatever their kind, so never call them files."
          )),
      action: String(
        localized: "Create a free account", table: "Onboarding",
        comment: "Opens sign-up from under a visitor's material"),
      strong: .medium, leads: true
    ) {
      router.present(.signIn)
    }
    .typeStyle(.body)
    .foregroundStyle(.mutedForeground)
  }

  /// Holding material, an account sends it with their goal; reaching for the paperclip, it adds it.
  private static func signUpLine(holding: Bool) -> AttributedString {
    holding
      ? AttributedString(
        localized: "**Create a free account** to send your material with your goal.",
        table: "Onboarding",
        comment:
          "Under the goal box when a visitor without an account has material in it. The link opens sign-up, and their words and material are kept for their return. Keep the ** around the words that open it."
      )
      : AttributedString(
        localized:
          "**Create a free account** to add a PDF, a photo of your notes or any text to your goal.",
        table: "Onboarding",
        comment:
          "Under the goal box when a visitor without an account adds material. The link opens sign-up. Keep the ** around the words that open it."
      )
  }

  private static func linked(_ line: AttributedString) -> AttributedString {
    var line = line

    for run in line.runs where run.inlinePresentationIntent?.contains(.stronglyEmphasized) == true {
      line[run.range].foregroundColor = Color(.foreground)
      line[run.range].underlineStyle = .softLink
    }

    return line
  }
}

private struct UploadsLeft: View {
  let allowance: Allowance

  var body: some View {
    HStack(spacing: 12) {
      AllowanceCells(allowance: allowance)

      Text(
        "\(allowance.left) uploads left", tableName: "Onboarding",
        comment: "Beside the cells of uploads a free learner has left, as in “2 uploads left”.")
    }
    .typeStyle(.data)
    .foregroundStyle(.mutedForeground)
    .accessibilityElement(children: .combine)
  }
}

/// Why attached material won't be read: material a goal found gone, to add again, and files with
/// nothing to read on them, in one line as main's, each named as its chip is.
enum MaterialUnread {
  static func message(_ items: [BoxMaterial]) -> AttributedString? {
    let lines = [unavailableLine(items), unreadableLine(items)].compactMap { $0 }.map {
      AttributedString(localized: $0)
    }

    return lines.reduce(nil) { joined, line in joined.map { $0 + " " + line } ?? line }
  }

  /// Names the one file a goal found gone; several are said together.
  private static func unavailableLine(_ items: [BoxMaterial]) -> LocalizedStringResource? {
    let unavailable = items.filter { $0.source?.isUnavailable == true }

    guard let first = unavailable.first else {
      return nil
    }

    return unavailable.count == 1
      ? LocalizedStringResource(
        "We can’t read “\(first.title)” anymore. Remove it and add it again.",
        table: "Onboarding",
        comment:
          "Under the learner's attached material when one item sent with their goal can't be read anymore. {title} is its name, like \"Cell cycle.pdf\"."
      )
      : LocalizedStringResource(
        "We can’t read some of your files anymore. Remove them and add them again.",
        table: "Onboarding",
        comment:
          "Under the learner's attached material when several items sent with their goal can't be read anymore."
      )
  }

  /// Names the one file with nothing to read on it; several are said together, and their red chips
  /// show which.
  private static func unreadableLine(_ items: [BoxMaterial]) -> LocalizedStringResource? {
    let unreadable = items.filter {
      $0.source?.readStatus == .unreadable && $0.source?.isUnavailable == false
    }

    guard let first = unreadable.first else {
      return nil
    }

    return unreadable.count == 1
      ? .unreadableMaterial(title: first.title)
      : LocalizedStringResource(
        "We couldn’t read these files. Try sharper photos or paste the text.",
        table: "Onboarding",
        comment:
          "Under the learner's attached material when nothing could be read on several of their files, like blurry photos of notes. The files are marked in red above."
      )
  }
}

/// Main's "What do you want to do?": after sending material with no words, what it's for. The
/// material shows as a quiet row, and one tap goes on.
struct MaterialIntentView: View {
  let composer: MaterialComposer
  let onPick: (MaterialIntent) -> Void

  var body: some View {
    ZoonkList {
      StepHeader(
        title: Text(
          "What do you want to do?", tableName: "Onboarding",
          comment: "Header over what to do with attached material"))

      Section {
        MaterialChips(composer: composer, removable: false)
          .layoutBlock(.graphic)
      }
      .listRowSeparator(.hidden)

      ChoiceRows(
        choices: [
          .init(
            value: MaterialIntent.exam,
            label: String(
              localized: "Prepare for an exam", table: "Onboarding",
              comment: "Material intent: the learner wants to prepare for an exam on it"),
            detail: Text(
              "Lessons and practice until exam day", tableName: "Onboarding",
              comment: "Under the exam material intent")),
          .init(
            value: .understand,
            label: String(
              localized: "Understand this material", table: "Onboarding",
              comment: "Material intent: lessons that teach it"),
            detail: Text(
              "Short lessons, in the right order", tableName: "Onboarding",
              comment: "Under the understand material intent")),
          .init(
            value: .questions,
            label: String(
              localized: "Ask questions", table: "Onboarding",
              comment: "Material intent: answers from it"),
            detail: Text(
              "Answers show where they came from", tableName: "Onboarding",
              comment: "Under the questions material intent")),
        ],
        onPick: onPick)
    }
  }
}

extension LocalizedStringResource {
  /// Under material with nothing to read on it, wherever it was added; pasted text has no title.
  nonisolated static func unreadableMaterial(title: String) -> LocalizedStringResource {
    let title = title.isEmpty ? AttachedSource.untitled : title

    return LocalizedStringResource(
      "We couldn’t read “\(title)”. Try a sharper photo or paste the text.",
      table: "Onboarding",
      comment:
        "Under the learner's attached material when nothing could be read on one file, like a blurry photo of notes. {title} is its name, like \"Notes.jpg\"."
    )
  }
}

extension LearnerSummaryStore {
  var canAttachMaterial: Bool {
    summary.value.map { !$0.identity.isAnonymous } ?? false
  }

  func atUploadsLimit(for composer: MaterialComposer?, allowance: PlanAllowance?) -> Bool {
    if case .notice = composer?.failure { return true }
    return canAttachMaterial
      && composer?.shownUploads(allowance)?.limit != nil
  }
}

extension [BoxMaterial] {
  fileprivate mutating func update(sourceID: String, _ change: (inout AttachedSource) -> Void) {
    if let index = firstIndex(where: { $0.source?.id == sourceID }), self[index].source != nil {
      change(&self[index].source!)
    }
  }
}

/// Why material couldn't be added or asked about. A cap is the shared notice, as on main: it says
/// when more comes back, follows its day while the screen is open and shows a guest the way to an
/// account; anything else is one line.
enum MaterialFailure: Equatable {
  case notice(HelpLimit)
  /// `isFailure`: failed on our side, rather than a limit or the material the line explains.
  case line(LocalizedStringResource, isFailure: Bool)

  init(_ error: Error, line: (Error) -> LocalizedStringResource) {
    if case .limit(let limit) = error as? OnboardingError {
      self = .notice(limit.help)
    } else {
      self = .line(line(error), isFailure: (error as? OnboardingError)?.isAnswer != true)
    }
  }
}

struct MaterialFailureView: View {
  let failure: MaterialFailure
  let kind: HelpLimit.Kind

  var body: some View {
    switch failure {
    case .notice(let limit):
      LimitNotice(limit: limit, kind: kind, mark: kind == .uploads ? "paperclip" : "lock")
    case .line(let message, let isFailure):
      FailureLine(message: message, reports: isFailure ? .line : nil)
    }
  }
}

struct MaterialEditor: View {
  @Bindable var composer: MaterialComposer
  let onSave: () -> Void

  @Environment(OnboardingStore.self) private var onboarding

  var body: some View {
    DetailsSheet(
      title: Text(
        "Your material", tableName: "Onboarding",
        comment: "Sheet to replace material the plan couldn't read")
    ) {
      Section {
        MaterialBox(
          words: $composer.words, composer: composer,
          label: Text("Your material", tableName: "Onboarding"),
          limit: PastedMaterial.maxTextLength, style: .body, returnKey: .send,
          isReadOnly: composer.isSending, onSubmit: save
        ) { EmptyView() }
        .disabled(composer.isSending)
        MaterialBoxNotes(composer: composer, isMaterialOnly: true)
      }
    } footer: {
      BusyButton(isBusy: composer.isSending, action: save) {
        Text("Save", tableName: "Onboarding", comment: "Reads the goal with the new material")
      }
      .buttonStyle(.mainAction)
      .disabled(!composer.canSendMaterial)
    }
  }

  private func save() {
    composer.sendMaterial(onboarding: onboarding) { onSave() }
  }
}
