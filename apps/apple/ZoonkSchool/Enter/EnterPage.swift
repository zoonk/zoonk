import SwiftUI

extension QuestionPage {
  /// One question of the way in under its one picture.
  init(
    _ title: LocalizedStringResource, kind: PictureKind?, @ViewBuilder content: () -> Content
  ) {
    self.init(String(localized: title), art: kind.map(Art.kind), content: content)
  }
}

/// The other ways in, under what this step asks for.
struct OtherWays: View {
  enum Way {
    case anotherClass, card, classCode, email
  }

  let ways: [Way]
  let flow: EnterFlow

  init(_ ways: [Way?], flow: EnterFlow) {
    self.ways = ways.compactMap(\.self)
    self.flow = flow
  }

  var body: some View {
    VStack(spacing: 12) {
      Doors {
        ForEach(ways, id: \.self) { way in
          switch way {
          case .anotherClass:
            Door(String(localized: "Another class", table: "Enter"), kind: .loginCode) {
              flow.go(.classCode)
            }
          case .card:
            Door(String(localized: "I have a card", table: "Enter"), kind: .loginCard) {
              flow.go(.camera)
            }
          case .classCode:
            Door(String(localized: "I have a class code", table: "Enter"), kind: .loginCode) {
              flow.go(.classCode)
            }
          case .email:
            Door(String(localized: "I use my email", table: "Enter"), kind: .message) {
              flow.go(.studentEmail)
            }
          }
        }
      }
      .centered()

      Button {
        flow.go(.email)
      } label: {
        Text("I’m not a student", tableName: "Enter").foregroundStyle(.mutedForeground)
      }
      .buttonStyle(.ghost)
    }
  }
}

/// Whose class or card this is about, in the bar.
struct SchoolTitle: ToolbarContent {
  let school: ClassNumbers.School?

  var body: some ToolbarContent {
    if let school {
      ToolbarItem(placement: .principal) {
        HStack(spacing: 10) {
          SchoolCrest(school)
          Text(verbatim: school.name)
            .typeStyle(.rowTitle)
            .lineLimit(1)
        }
        .accessibilityElement(children: .combine)
      }
    }
  }
}
