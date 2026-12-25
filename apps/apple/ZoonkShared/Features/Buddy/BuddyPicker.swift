import SwiftUI

private let buddyNameMaxLength = 24

/// The four buddies as cards, the chosen one's name a field in its card, filled with the buddy's own
/// name. A name the learner typed moves with the choice; an untouched one becomes the new buddy's
/// own. An empty or untouched name keeps the buddy's own name in each language.
struct BuddyPickerSections: View {
  @Binding var kind: BuddyKind
  @Binding var name: String
  /// How grown and awake each is drawn.
  let look: BuddyLook
  var glasses: BuddyGlasses = .round

  var body: some View {
    Section {
      BuddyCards(kind: $kind, name: $name, look: look, glasses: glasses)
        .listRowSeparator(.hidden)
    }
  }
}

/// Main's `BuddyPicker` options: a card per buddy, two to a row and four once the row is 32rem wide,
/// or one where the largest words would cut a name, each the buddy drawn whole over its name, the pick on the pick's fill.
private struct BuddyCards: View {
  @Binding var kind: BuddyKind
  @Binding var name: String
  let look: BuddyLook
  let glasses: BuddyGlasses

  @ScaledMetric(relativeTo: .body) private var fourColumnWidth: CGFloat = 512
  @Environment(\.stacksContent) private var isStacked
  @State private var columns = 2

  var body: some View {
    LazyVGrid(
      columns: Array(
        repeating: GridItem(.flexible(), spacing: 12, alignment: .top),
        count: isStacked ? 1 : columns),
      spacing: 12
    ) {
      ForEach(buddyKinds, id: \.self) { option in
        BuddyCard(
          kind: option, base: look, glasses: kind == option ? glasses : .round,
          isPicked: kind == option, name: $name
        ) {
          kind = option
        }
      }
    }
    .onGeometryChange(for: Int.self) { [fourColumnWidth] in
      $0.size.width >= fourColumnWidth ? 4 : 2
    } action: {
      columns = $0
    }
  }
}

private struct BuddyCard: View {
  let kind: BuddyKind
  let base: BuddyLook
  let glasses: BuddyGlasses
  let isPicked: Bool
  @Binding var name: String
  let action: () -> Void

  @Environment(\.stacksContent) private var isStacked
  @ScaledMetric(relativeTo: .body) private var nameRow = 44.0

  private var look: BuddyLook {
    var look = base
    look.kind = kind
    look.glasses = glasses
    return look
  }

  var body: some View {
    if isPicked {
      card
        .accessibilityElement(children: .contain)
        .accessibilityAddTraits(.isSelected)
    } else {
      Button(action: action) { card }
        .buttonStyle(.plain)
        .layoutCellControl("card")
    }
  }

  private var card: some View {
    VStack(spacing: 8) {
      BuddyCharacter(look: look, expression: .happy)
        .frame(height: 92)
        .accessibilityHidden(true)

      Group {
        if isPicked {
          BuddyNameField(kind: kind, name: $name)
        } else {
          Text(buddyName(kind: kind, name: nil))
            .typeStyle(.rowTitle.weight(.semibold))
            .foregroundStyle(Color(.foreground))
        }
      }
      // Side by side, the picked one's field and the others' names take the same room.
      .frame(maxWidth: .infinity, minHeight: isStacked ? 44 : nameRow)
    }
    .multilineTextAlignment(.center)
    .frame(maxWidth: .infinity)
    .padding(12)
    .padding(.top, 16)
    .overlay(alignment: .topTrailing) {
      ChoiceMark(kind: .one, isPicked: isPicked)
        .padding(12)
    }
    .answerSurface(isPicked ? .picked : .idle, cornerRadius: Radius.xl)
  }
}

/// The chosen buddy's name, in its card: filled with the buddy's own name until the learner types
/// one, with a pencil saying it can change.
private struct BuddyNameField: View {
  let kind: BuddyKind
  @Binding var name: String

  @State private var text: String
  @FocusState private var isFocused: Bool

  init(kind: BuddyKind, name: Binding<String>) {
    self.kind = kind
    _name = name
    _text = State(initialValue: name.wrappedValue.isEmpty ? kind.name : name.wrappedValue)
  }

  var body: some View {
    HStack(spacing: 6) {
      // As wide as the name, up to the card: a text field alone is as wide as it's let be.
      Text(verbatim: text.isEmpty ? kind.name : text)
        .lineLimit(1)
        .padding(.horizontal, 2)
        .hidden()
        .overlay {
          FittedTextInput(text: $text, limit: buddyNameMaxLength, showsCount: false) {
            text, selection in
            TextField(text: text, selection: selection, prompt: Text(kind.name)) {
              Text(
                "Name", tableName: "Buddy",
                comment: "[profile-or-buddy-name] The buddy's custom name")
            }
          }
          .focused($isFocused)
        }
        .typeStyle(.rowTitle.weight(.semibold))
        .multilineTextAlignment(.center)
        .textInputAutocapitalization(.sentences)
        .submitLabel(.done)

      Image(systemName: "pencil")
        .typeStyle(.rowTitle)
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)
    }
    .padding(.horizontal, 12)
    .frame(maxWidth: .infinity, minHeight: 44)
    .background(Color(.systemBackground), in: .rect(cornerRadius: Radius.lg))
    .overlay {
      RoundedRectangle(cornerRadius: Radius.lg).strokeBorder(
        isFocused ? Color(.foreground) : Color.border)
    }
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .onChange(of: text) { _, typed in
      let trimmed = typed.trimmingCharacters(in: .whitespacesAndNewlines)
      name = trimmed == kind.name ? "" : trimmed
    }
  }
}
