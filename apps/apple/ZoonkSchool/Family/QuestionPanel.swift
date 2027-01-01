import SwiftUI

/// `alarm` is a child nobody has found, solid and with its own ink in both themes, and `needed` one who
/// isn't there.
enum PanelGround {
  case alarm, asks, needed
}

/// Who asks, and how they're drawn: a person, or the school's crest when it's the school itself.
struct PanelAsker {
  let words: String
  var face: FacePerson?
  var crest: SchoolCrest?
  /// Opens where they write to each other.
  var open: (() -> Void)?
}

/// One thing a school asks a family, large: who asks, the question, its answers, and a button that
/// reads all of it. The same on Today, in their messages and where a link opens it. On a phone it runs
/// to both edges of the screen.
struct QuestionPanel<Content: View>: View {
  /// Nil on a page that's already under their name.
  var asker: PanelAsker?
  var ground = PanelGround.asks
  let question: String
  var more = ""
  /// What the question is in.
  let language: String
  /// What the sender's words are in, when nobody could translate them.
  let writtenIn: String
  /// What's read aloud after the question, such as its answers.
  var heard: [String] = []
  var recording: (() async -> Data?)?
  @ViewBuilder let content: Content

  @Environment(\.horizontalSizeClass) private var sizeClass
  @Environment(\.listRowGutter) private var gutter
  @Environment(\.colorScheme) private var scheme

  private var isWide: Bool { sizeClass == .regular }

  var body: some View {
    VStack(alignment: .leading, spacing: 24) {
      if let asker {
        MarkedRow(alignment: .center) {
          opens(asker) { face(of: asker) }.accessibilityHidden(true)
        } content: {
          opens(asker) {
            HStack(spacing: 12) {
              Text(verbatim: asker.words)
                .typeStyle(.rowTitle)
                .multilineTextAlignment(.leading)
                .fixedSize(horizontal: false, vertical: true)
              if asker.open != nil {
                Image(systemName: "chevron.forward")
                  .imageScale(.small)
                  .opacity(0.6)
                  .accessibilityHidden(true)
              }
            }
            .frame(minHeight: 44)
            .contentShape(.rect)
          }
        } end: {
          readAloud
        }
        asked
      } else {
        HStack(alignment: .top, spacing: 12) {
          asked.frame(maxWidth: .infinity, alignment: .leading)
          readAloud
        }
      }

      content
    }
    .frame(maxWidth: 768, alignment: .leading)
    .padding(.vertical, isWide ? 32 : 24)
    .padding(.horizontal, isWide ? 32 : 0)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background {
      if isWide {
        RoundedRectangle(cornerRadius: Radius.xl, style: .continuous).fill(color)
      } else {
        color.padding(.horizontal, -gutter)
      }
    }
    .environment(\.colorScheme, ground == .alarm ? .light : scheme)
    .accessibilityElement(children: .contain)
  }

  @ViewBuilder private func face(of asker: PanelAsker) -> some View {
    if let face = asker.face {
      PersonFace(person: face, size: 40)
    } else if let crest = asker.crest {
      crest.sized(40)
    }
  }

  @ViewBuilder private func opens(
    _ asker: PanelAsker, @ViewBuilder _ content: () -> some View
  ) -> some View {
    if let open = asker.open {
      Button(action: open, label: content).buttonStyle(.press)
    } else {
      content()
    }
  }

  private var asked: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text(verbatim: question)
        .typeStyle(isWide ? .heroTitle : .pageTitle)
        .fixedSize(horizontal: false, vertical: true)
        .accessibilityAddTraits(.isHeader)
        .writtenIn(language)

      if !more.isEmpty {
        Text(verbatim: more)
          .typeStyle(.lessonText)
          .fixedSize(horizontal: false, vertical: true)
          .textSelection(.enabled)
          .writtenIn(writtenIn)
      }
    }
  }

  private var readAloud: some View {
    ReadAloudButton(
      language: writtenIn, lines: [asker?.words ?? "", question, more] + heard,
      recording: recording)
  }

  private var color: Color {
    switch ground {
    case .alarm: .warning
    case .asks: Color.success.opacity(0.14)
    case .needed: Color.warning.opacity(0.15)
    }
  }
}
