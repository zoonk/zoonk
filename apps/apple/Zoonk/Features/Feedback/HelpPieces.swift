import SwiftUI

/// Main's `FeedbackTopics`: what a Help message is, picked before it's written. The picked one is
/// filled.
struct FeedbackTopics: View {
  @Binding var topic: FeedbackTopic?

  var body: some View {
    FlowLayout(spacing: 8) {
      ForEach(FeedbackTopic.allCases, id: \.self) { item in
        let isPicked = topic == item
        let button = Button {
          topic = item
        } label: {
          Label {
            item.label
          } icon: {
            Image(systemName: item.symbolName)
          }
        }

        Group {
          if isPicked {
            button.buttonStyle(.mainAction)
          } else {
            button.buttonStyle(.outline)
          }
        }
        .choiceTraits(.one, isPicked: isPicked)
      }
    }
    .accessibilityElement(children: .contain)
    .accessibilityLabel(
      Text(
        "What's your message about?", tableName: "Feedback",
        comment: "Names the Question, Problem and Idea choices on the Help form."))
  }
}

extension FeedbackTopic {
  var label: Text {
    switch self {
    case .question:
      Text(
        "Question", tableName: "Feedback",
        comment: "[feedback-topic] A kind of message on the Help form: a question about Zoonk.")
    case .problem:
      Text(
        "Problem", tableName: "Feedback",
        comment:
          "[feedback-topic] A kind of message on the Help form: something in Zoonk that went wrong."
      )
    case .idea:
      Text(
        "Idea", tableName: "Feedback",
        comment: "A kind of message on the Help form: an idea for Zoonk.")
    }
  }

  var prompt: Text {
    switch self {
    case .question:
      Text(
        "How can we help you?", tableName: "Feedback",
        comment: "Placeholder in the feedback message field.")
    case .problem:
      Text("What went wrong, and what were you doing?", tableName: "Feedback")
    case .idea:
      Text("What would make Zoonk better for you?", tableName: "Feedback")
    }
  }

  fileprivate var symbolName: String {
    switch self {
    case .question: "bubble.left"
    case .problem: "ladybug"
    case .idea: "lightbulb"
    }
  }
}

/// Main's `FollowZoonkRow`: one row with how many places Zoonk posts in, opening a sheet that
/// names each of them.
struct FollowZoonkRow: View {
  @State private var isOpen = false

  var body: some View {
    Button {
      isOpen = true
    } label: {
      ListRow(
        Text(
          "Follow Zoonk", tableName: "Feedback",
          comment:
            "A row on the Help form that opens the list of Zoonk's blog and social media profiles."
        )
      ) {
        RowSymbol("at")
      } trailing: {
        Text(
          "\(FollowPlace.all.count) places", tableName: "Feedback",
          comment:
            "At the end of the Follow Zoonk row on the Help form: how many blog and social media profiles it lists."
        )
        .typeStyle(.data)
      }
      .disclosureChevron()
    }
    .foregroundStyle(.primary)
    .sheet(isPresented: $isOpen) {
      DetailsSheet(
        title: Text(
          "Follow Zoonk", tableName: "Feedback",
          comment:
            "A row on the Help form that opens the list of Zoonk's blog and social media profiles."
        )
      ) {
        Section {
          ForEach(FollowPlace.all, id: \.name) { place in
            Link(destination: place.url) {
              ListRow(Text(verbatim: place.name)) {
                place.icon
                  .resizable()
                  .scaledToFit()
                  .frame(width: 20, height: 20)
                  .foregroundStyle(Color(.foreground))
              } trailing: {
                Image(systemName: "arrow.up.right.square")
                  .foregroundStyle(.mutedForeground)
              }
            }
            .foregroundStyle(.primary)
          }
        }
      }
    }
  }
}

/// Where Zoonk posts, in main's order (`getSocialProfiles`); Portuguese has its own profiles.
private struct FollowPlace {
  let name: String
  let icon: Image
  let url: URL

  static var all: [FollowPlace] {
    let isPortuguese = currentCourseCatalogLanguage() == "pt"

    func place(_ name: String, asset: String, _ english: String, _ portuguese: String)
      -> FollowPlace
    {
      FollowPlace(
        name: name, icon: Image("Brands/\(asset)"),
        url: URL(string: isPortuguese ? portuguese : english)!)
    }

    return [
      FollowPlace(
        name: String(
          localized: "Blog", table: "Feedback", comment: "Zoonk's blog, in the Follow Zoonk list"),
        icon: Image(systemName: "newspaper"), url: URL(string: "https://blog.zoonk.com")!),
      place("X", asset: "x", "https://x.com/zoonkcom", "https://x.com/zoonkbr"),
      place(
        "LinkedIn", asset: "linkedin", "https://www.linkedin.com/company/zoonk",
        "https://www.linkedin.com/company/zoonk"),
      place("GitHub", asset: "github", "https://github.com/zoonk", "https://github.com/zoonk"),
      place(
        "Instagram", asset: "instagram", "https://www.instagram.com/zoonkcom",
        "https://www.instagram.com/zoonkbr"),
      place(
        "YouTube", asset: "youtube", "https://www.youtube.com/@zoonkcom",
        "https://www.youtube.com/@zoonkbr"),
      place(
        "Threads", asset: "threads", "https://www.threads.net/@zoonkcom",
        "https://www.threads.net/@zoonkbr"),
      place(
        "Reddit", asset: "reddit", "https://www.reddit.com/r/zoonk",
        "https://www.reddit.com/r/ZoonkBrasil"),
      place(
        "TikTok", asset: "tiktok", "https://www.tiktok.com/@zoonkcom",
        "https://www.tiktok.com/@zoonkbr"),
      place(
        "Facebook", asset: "facebook", "https://www.facebook.com/zoonkcom",
        "https://www.facebook.com/zoonkbr"),
    ]
  }
}
