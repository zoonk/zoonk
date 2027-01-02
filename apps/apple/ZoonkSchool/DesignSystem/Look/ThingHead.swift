import SwiftUI

/// A page's title beside its picture, a class's circle or a person's face, with its one number or a chip
/// at the end.
struct ThingHead<Readout: View>: View {
  let title: String
  var art: Art?
  var line: String?
  @ViewBuilder let readout: Readout

  init(
    _ title: String, art: Art? = nil, line: String? = nil,
    @ViewBuilder readout: () -> Readout = { EmptyView() }
  ) {
    self.title = title
    self.art = art
    self.line = line
    self.readout = readout()
  }

  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    // The readout goes under a title it has no room beside.
    ViewThatFits(in: .horizontal) {
      if !isStacked {
        HStack(spacing: 12) {
          head(isWhole: true)
          Spacer(minLength: 0)
          readout
        }
      }
      VStack(alignment: .leading, spacing: 8) {
        head(isWhole: false)
        readout
      }
    }
    .frame(maxWidth: .infinity, alignment: .leading)
    .listRowSeparator(.hidden)
    .listBlock()
  }

  private func head(isWhole: Bool) -> some View {
    HStack(spacing: 16) {
      if let art { ArtView(art: art, side: sizeClass == .regular ? 80 : 64) }
      VStack(alignment: .leading, spacing: 4) {
        name(isWhole: isWhole)
        if let line {
          Text(verbatim: line)
            .typeStyle(.body)
            .foregroundStyle(.mutedForeground)
            .fixedSize(horizontal: false, vertical: true)
        }
      }
    }
  }

  @ViewBuilder private func name(isWhole: Bool) -> some View {
    let words = Text(withSigns: title).typeStyle(.pageTitle).heroTitle()

    if isWhole {
      // On one line, or the readout leaves it the row.
      words.lineLimit(1).fixedSize()
    } else {
      words.wholeWords(title, in: .pageTitle, balanced: true)
        .fixedSize(horizontal: false, vertical: true)
    }
  }
}

/// The subjects of a class as circles, one of which the page is about, and "+" at the end for whoever
/// may add one.
struct SubjectRow: View {
  struct Subject: Identifiable {
    let id: String
    let name: String
    let art: Art
    let pick: () -> Void
  }

  struct Add {
    let label: String
    let open: () -> Void
  }

  let subjects: [Subject]
  let current: String?
  var add: Add?

  /// As wide as two lines of a long subject.
  @ScaledMetric(relativeTo: .caption) private var itemWidth = 88.0
  @Environment(\.stacksContent) private var isStacked

  var body: some View {
    if isStacked {
      // One under the other, they'd push what the page is about off the screen.
      ScrollView(.horizontal) { HStack(alignment: .top, spacing: 6) { items } }
        .scrollIndicators(.hidden)
        .scrollClipDisabled()
    } else {
      FlowLayout(spacing: 6, alignment: .top, rowSpacing: 8) { items }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  @ViewBuilder private var items: some View {
    ForEach(subjects) { subject in
      let isCurrent = subject.id == current
      Button(action: subject.pick) {
        VStack(alignment: .leading, spacing: 6) {
          ClassCircle(
            name: subject.name, state: isCurrent ? .chosen : .plain, picture: subject.art,
            isNamed: true)
          Text(verbatim: subject.name)
            .typeStyle(isCurrent ? .meta.weight(.semibold) : .meta)
            .foregroundStyle(isCurrent ? Color(.foreground) : .mutedForeground)
            .multilineTextAlignment(.leading)
            .lineLimit(3)
        }
        .frame(width: itemWidth, alignment: .leading)
        .padding(.vertical, 4)
        .contentShape(.rect)
      }
      .buttonStyle(.press)
      .accessibilityElement(children: .combine)
      .accessibilityAddTraits(isCurrent ? [.isButton, .isSelected] : .isButton)
    }
    if let add {
      Button(action: add.open) {
        Image(systemName: "plus")
          .foregroundStyle(.mutedForeground)
          .frame(width: 52, height: 52)
          .overlay {
            Circle().strokeBorder(.input, style: StrokeStyle(lineWidth: 1, dash: [4]))
          }
          .padding(.vertical, 4)
          .contentShape(.rect)
      }
      .buttonStyle(.press)
      .accessibilityLabel(Text(verbatim: add.label))
    }
  }
}
