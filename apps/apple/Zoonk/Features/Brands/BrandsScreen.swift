import SwiftUI

/// Main's Brands: the ones someone follows with what's new, then more to follow. Someone without a
/// session sees every brand, as on main's public list.
struct BrandsScreen: View {
  @Environment(BrandsStore.self) private var store
  @Environment(SessionStore.self) private var session
  @State private var visit = FollowVisit()

  var body: some View {
    Group {
      if session.state.isSignedOut {
        visitor
      } else {
        learner
      }
    }
    .followVisit(visit)
  }

  private var learner: some View {
    Group {
      switch store.followed.state {
      case .loaded(let brands):
        BrandList(following: brands.following, more: brands.more.map(\.brand), follows: true)
      case .empty:
        NoBrands()
      case .failed(let error) where error != .unauthorized:
        BrandsFailure { await store.followed.refresh() }
      default:
        PageLoading()
      }
    }
    .loads(store.followed)
  }

  private var visitor: some View {
    Group {
      switch store.list.state {
      case .loaded(let brands):
        BrandList(following: [], more: brands, follows: false)
      case .empty:
        NoBrands()
      case .failed:
        BrandsFailure { await store.list.refresh() }
      default:
        PageLoading()
      }
    }
    .loads(store.list)
    .visitorLogIn()
  }
}

private struct BrandList: View {
  @Environment(BrandsStore.self) private var store
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @State private var query = ""

  let following: [FollowedBrand]
  let more: [Brand]
  let follows: Bool

  var body: some View {
    let shownFollowing = following.filter { matches($0.brand) }
    let shownMore = more.filter(matches)

    ZoonkList {
      if horizontalSizeClass != .compact {
        Section {
          PageHeader(AppTab.brands.title)
        }

        Section {
          BrandSearchField(query: $query)
        }
      }

      if !shownFollowing.isEmpty {
        Section {
          ForEach(shownFollowing) { brand in
            FollowedBrandRow(followed: brand)
          }
        } header: {
          SectionTitle(
            Text(
              "Following", tableName: "Brands",
              comment: "[list-title] Over the list of brands the person follows."))
        }
      }

      if !shownMore.isEmpty {
        Section {
          ForEach(shownMore) { brand in
            MoreBrandRow(brand: brand, follows: follows)
          }
        } header: {
          if follows {
            SectionTitle(moreTitle)
          }
        }
      }

      if shownFollowing.isEmpty, shownMore.isEmpty {
        if isSearching {
          Section {
            ProgressView()
              .frame(maxWidth: .infinity)
          }
        } else {
          NoMatch(
            line: Text(
              "“\(words)” isn’t here yet.", tableName: "Brands",
              comment:
                "Shown when no brand on the list matches what the person typed in its search. The value is what they typed."
            ))
        }
      }
    }
    .lonePage()
    .modifier(BrandsBar(query: $query, holdsField: horizontalSizeClass == .compact))
    .task(id: words) {
      guard !words.isEmpty, (try? await Task.sleep(for: .milliseconds(250))) != nil else {
        return
      }

      await store.search(words).load()
    }
  }

  private var moreTitle: Text {
    following.isEmpty
      ? Text(
        "Brands to follow", tableName: "Brands",
        comment: "Over the list of brands when the person follows none yet.")
      : Text(
        "More to follow", tableName: "Brands",
        comment: "Over the brands the person doesn't follow yet, under the ones they do.")
  }

  private var words: String {
    query.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// Names match as they're typed; what a product's name finds comes from the search.
  private func matches(_ brand: Brand) -> Bool {
    words.isEmpty || brand.name.localizedStandardContains(words)
      || store.search(words).value?.contains(brand.id) == true
  }

  private var isSearching: Bool {
    switch store.search(words).state {
    case .idle, .loading: true
    case .loaded, .empty, .failed: false
    }
  }
}

/// Nobody here makes it: a plan doesn't need them to be, so a goal can still start.
private struct NoMatch: View {
  @Environment(AppRouter.self) private var router

  let line: Text

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 16) {
        line
          .typeStyle(.body)
          .accessibilityAddTraits(.updatesFrequently)

        Button {
          router.open(.startGoal())
        } label: {
          Text("Start a goal", tableName: "Brands")
        }
        .buttonStyle(.outline)
      }
      .listRowSeparator(.hidden)
    }
  }
}

private struct NoBrands: View {
  var body: some View {
    ZoonkList {
      Section {
        PageHeader(AppTab.brands.title)
      }

      NoMatch(line: Text("No brands here yet.", tableName: "Brands"))
    }
    .lonePage()
    .barTitleAfterHero(String(localized: AppTab.brands.title))
  }
}

private struct BrandsFailure: View {
  let retry: () async -> Void

  var body: some View {
    PageLoadFailure {
      Label {
        Text("Brands didn’t load", tableName: "Brands", comment: "The list of brands didn't load")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } description: {
      Text("Check your connection and try again.", tableName: "Brands")
    } retry: {
      await retry()
    }
    .barTitleAfterHero(String(localized: AppTab.brands.title))
  }
}

private let searchPrompt = Text("Search brands", tableName: "Brands")

/// Under the title on a wide window, as on main: in the bar it would shrink to a second magnifier
/// beside the app's own search.
private struct BrandSearchField: View {
  @Binding var query: String
  @FocusState private var isFocused: Bool

  var body: some View {
    HStack(spacing: 10) {
      Image(systemName: "magnifyingglass")
        .foregroundStyle(.mutedForeground)
        .accessibilityHidden(true)

      TextField(text: $query, prompt: searchPrompt) {
        searchPrompt
      }
      .autocorrectionDisabled()
      .submitLabel(.search)
      .focused($isFocused)
    }
    .typeStyle(.body)
    .fieldBorder(isFocused: isFocused)
    .contentShape(.rect)
    .onTapGesture { isFocused = true }
    .listRowSeparator(.hidden)
    .listBlock()
  }
}

/// On a phone the field is pinned under the bar, which names the page.
private struct BrandsBar: ViewModifier {
  @Binding var query: String
  let holdsField: Bool

  func body(content: Content) -> some View {
    if holdsField {
      content
        .navigationTitle(Text(AppTab.brands.title))
        .toolbarTitleDisplayMode(.inline)
        .searchable(
          text: $query, placement: .navigationBarDrawer(displayMode: .always),
          prompt: searchPrompt)
    } else {
      content.barTitleAfterHero(String(localized: AppTab.brands.title))
    }
  }
}
