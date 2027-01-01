import SwiftUI

struct AccountToolbarButton: View {
  @Environment(LearnerSummaryStore.self) private var learner
  @Environment(SessionStore.self) private var session

  let action: () -> Void

  /// The plain icon until the summary says it's an account, as main's `LearnerAvatar`: a guest has no
  /// name of their own (auth calls them "Anonymous").
  private var named: AccountUser? {
    learner.summary.value?.identity.isAnonymous == false ? session.account?.user : nil
  }

  var body: some View {
    Button(action: action) {
      Label {
        Text("Account", tableName: "Account", comment: "Accessibility label for the account button")
      } icon: {
        AccountAvatar(user: named, size: 28, isInBar: true)
      }
    }
  }
}

struct AccountAvatar: View {
  @Environment(\.colorScheme) private var colorScheme
  @Environment(\.displayScale) private var displayScale
  @Environment(\.imageLoader) private var images

  private let initials: String?
  private let imageURL: URL?
  private let isInBar: Bool
  let size: CGFloat

  init(user: AccountUser?, size: CGFloat, isInBar: Bool = false) {
    initials = user.map { Self.initials(of: $0.preferredName) }
    imageURL = user?.image.flatMap(URL.init(string:))
    self.isInBar = isInBar
    self.size = size
  }

  init(name: String, image: String?, size: CGFloat) {
    let initials = Self.initials(of: name)
    self.initials = initials.isEmpty ? nil : initials
    imageURL = image.flatMap(URL.init(string:))
    isInBar = false
    self.size = size
  }

  /// "Ana Maria Souza" is "AS", as on the web.
  private static func initials(of name: String) -> String {
    let words = name.split(whereSeparator: \.isWhitespace)
    let ends = [words.first, words.count > 1 ? words.last : nil]
    return ends.compactMap { $0?.first.map(String.init) }.joined().uppercased()
  }

  var body: some View {
    if let imageURL, let images {
      // The photo is public, so its request carries no session.
      ArtworkImage(loader: images, token: nil, url: imageURL) { phase in
        if case .loaded(let photo) = phase {
          avatar(photo)
        } else {
          avatar(nil)
        }
      }
    } else {
      avatar(nil)
    }
  }

  /// In a bar the circle is drawn into one image, because a Mac's bar keeps only a label's picture
  /// or words: a photo would make the button as wide as its file, and initials would lose the circle.
  @ViewBuilder
  private func avatar(_ photo: Image?) -> some View {
    if isInBar, let image = drawn(circle(photo)) {
      Image(uiImage: image)
    } else {
      circle(photo)
    }
  }

  private func drawn(_ content: some View) -> UIImage? {
    let renderer = ImageRenderer(content: content.environment(\.colorScheme, colorScheme))
    renderer.scale = displayScale
    return renderer.uiImage?.withRenderingMode(.alwaysOriginal)
  }

  private func circle(_ photo: Image?) -> some View {
    Group {
      if let photo {
        photo.resizable().scaledToFill()
      } else {
        fallback
      }
    }
    .frame(width: size, height: size)
    .background(.muted, in: Circle())
    .clipShape(Circle())
    .overlay { Circle().strokeBorder(.border, lineWidth: 1) }
    .contentShape(Circle())
  }

  @ViewBuilder
  private var fallback: some View {
    if let initials {
      Text(verbatim: initials)
        .typeStyle(TypeStyle(size: size * 0.42, relativeTo: .body, weight: .semibold))
        // The circle already grows with Dynamic Type, so its letter only follows the circle.
        .dynamicTypeSize(.large)
        .foregroundStyle(.mutedForeground)
    } else {
      Image(systemName: "person.crop.circle.fill")
        .resizable()
        .symbolRenderingMode(.hierarchical)
        .foregroundStyle(.mutedForeground)
    }
  }
}

#Preview {
  AccountAvatar(user: nil, size: 44)
}
