import SwiftUI

/// One thing that waits: what it is or whose, its name and one short thing more.
struct WaitingThing: Identifiable {
  let id: String
  let art: Art
  let title: String
  var line: String?
  /// For whoever works at more than one school.
  var crest: SchoolCrest?
  /// A change behind it is on its way.
  var isBusy = false
  let open: () -> Void
}

/// A cover with what waits under it: three cards, or two rows on a phone, and then how many more. It
/// says how many, since a thing left out in silence is one nobody does.
struct SchoolShelf<Cover: View>: View {
  let things: [WaitingThing]
  /// Where all of them are.
  let openAll: () -> Void
  @ViewBuilder let cover: () -> Cover

  init(
    things: [WaitingThing] = [], openAll: @escaping () -> Void = {},
    @ViewBuilder cover: @escaping () -> Cover = { EmptyView() }
  ) {
    self.things = things
    self.openAll = openAll
    self.cover = cover
  }

  var body: some View {
    CoverShelf(cover: cover) {
      ForEach(shown(3)) { thing in
        Button(action: thing.open) {
          PictureCard(name: thing.title) { side in
            ArtView(art: thing.art, side: side)
          } corner: {
            if thing.isBusy {
              ProgressView().controlSize(.small)
            } else if let crest = thing.crest {
              crest
            }
          } foot: {
            if let line = thing.line { WaitingLine(line, alignment: .center) }
          }
        }
        .buttonStyle(.press)
        .accessibilityElement(children: .combine)
      }
    } rows: {
      if !things.isEmpty {
        VStack(spacing: 0) {
          ForEach(shown(2)) { WaitingRow(thing: $0) }
        }
      }
    }
  }

  private func shown(_ most: Int) -> [WaitingThing] {
    guard things.count > most else { return things }
    let more = things.count - most
    return things.prefix(most) + [
      WaitingThing(
        id: "more",
        art: .drawing { side in
          AnyView(
            Image(systemName: "ellipsis")
              .resizable().scaledToFit()
              .foregroundStyle(.mutedForeground)
              .frame(width: side * 0.3)
              .frame(width: side * 0.8, height: side * 0.8)
              .background(most == 2 ? Color.muted : Color(.background), in: .circle))
        },
        title: String(
          localized: "waitingMore", defaultValue: "\(more) more", table: "Look",
          comment:
            "[button] Opens the list of everything that waits for somebody, past the first ones."),
        open: openAll)
    ]
  }
}

/// One of them as a row, as on a phone and in the list of all of them.
struct WaitingRow: View {
  let thing: WaitingThing

  var body: some View {
    Button(action: thing.open) {
      HStack(spacing: 12) {
        ArtView(art: thing.art, side: 44)
        VStack(alignment: .leading, spacing: 2) {
          Text(verbatim: thing.title)
            .typeStyle(.rowTitle)
            .foregroundStyle(Color(.foreground))
          if let line = thing.line { WaitingLine(line, alignment: .leading) }
        }
        .multilineTextAlignment(.leading)
        .frame(maxWidth: .infinity, alignment: .leading)
        if let crest = thing.crest { crest }
      }
      .padding(.vertical, 8)
      .disclosureChevron(isBusy: thing.isBusy)
    }
    .buttonStyle(.press)
    .accessibilityElement(children: .combine)
  }
}

private struct WaitingLine: View {
  let words: String
  let alignment: TextAlignment

  init(_ words: String, alignment: TextAlignment) {
    self.words = words
    self.alignment = alignment
  }

  var body: some View {
    Text(verbatim: words)
      .typeStyle(.meta)
      .foregroundStyle(.mutedForeground)
      .multilineTextAlignment(alignment)
  }
}
