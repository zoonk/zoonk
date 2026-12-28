import SwiftUI

struct BrandsScreen: View {
  @Environment(BrandsStore.self) private var store
  @Environment(PeopleStore.self) private var people
  @Environment(SessionStore.self) private var session

  var body: some View {
    Group {
      if session.state.isSignedOut {
        visitor
      } else {
        learner
      }
    }

  }

  private var learner: some View {
    Group {
      switch store.followed.state {
      case .loaded(let brands):
        BrandList(
          following: brands.following, all: brands.all,
          productNames: brands.productNames, follows: true)
      case .empty:
        NoBrands()
      case .failed(let error) where error != .unauthorized:
        BrandsFailure { await store.followed.refresh() }
      default:
        PageLoading()
      }
    }
    .loads(people.following, refreshable: false)
    .loads(store.followed)
  }

  private var visitor: some View {
    Group {
      switch store.list.state {
      case .loaded(let page):
        BrandList(following: [], all: page.brands, productNames: [:], follows: false)
      case .empty:
        NoBrands()
      case .failed:
        BrandsFailure { await store.list.refresh() }
      default:
        PageLoading()
      }
    }
    .loads(store.list)
    .offersLogIn()
  }
}

private struct BrandList: View {
  @Environment(BrandsStore.self) private var store
  @Environment(\.horizontalSizeClass) private var horizontalSizeClass
  @State private var query = ""

  let following: [FollowedBrand]
  let all: [Brand]
  let productNames: [Brand.ID: [String]]
  /// Whose list this is: a learner's comes whole, a visitor's a page at a time.
  let follows: Bool

  var body: some View {
    let shownFollowing = following.filter { matches($0.brand, products: $0.productNames) }
    let shownMore =
      all.filter { matches($0, products: productNames[$0.id, default: []]) } + unlisted

    ProfileColumns(canSplit: !shownFollowing.isEmpty && !shownMore.isEmpty) {
      if horizontalSizeClass != .compact {
        Section {
          PageHeader(AppTab.brands.title)
        }

        Section {
          BrandSearchField(query: $query)
        }
      }

      if follows { FollowedPeopleSection(query: words) }
      if !shownFollowing.isEmpty {
        Section {
          ForEach(shownFollowing) { brand in
            FollowedBrandRow(followed: brand, inDirectory: true)
          }
        } header: {
          SectionTitle(
            Text(
              "Following", tableName: "Brands",
              comment: "Over the brands and products the person follows."))
        }
      }

    } details: {
      if !shownMore.isEmpty {
        Section {
          ForEach(shownMore) { brand in
            let endsPage = pages && brand.id == shownMore.last?.id

            PageLink(route: .brand(slug: brand.slug)) { DirectoryCard(brand: brand) }
              .listRowSeparator(.hidden)
              .task(id: endsPage ? store.list.revision : nil) {
                if endsPage { await store.loadMore() }
              }
          }
        } header: {
          if !shownFollowing.isEmpty {
            SectionTitle(
              Text(
                "All brands", tableName: "Brands",
                comment: "Over every brand, under the ones the person follows."))
          }
        }
      }

      if let lookup, case .failed = lookup.state {
        MoreFailure { await lookup.refresh() }
      } else if shownFollowing.isEmpty, shownMore.isEmpty {
        if isSearching {
          MoreLoading()
        } else {
          NoMatch(
            line: Text(
              "“\(words)” isn’t here yet.", tableName: "Brands",
              comment:
                "Shown when no brand on the list matches what the person typed in its search. The value is what they typed."
            ))
        }
      } else if pages, store.loadMoreFailed {
        MoreFailure { await store.loadMore() }
      } else if pages, store.isLoadingMore {
        MoreLoading()
      }
    }
    .modifier(BrandsBar(query: $query, holdsField: horizontalSizeClass == .compact))
    .task(id: words) {
      guard let lookup, (try? await Task.sleep(for: .milliseconds(250))) != nil else {
        return
      }

      await lookup.load()
    }
  }

  private var words: String {
    query.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// Only the server knows every brand a visitor could find.
  private var lookup: Resource<[Brand]>? {
    follows || words.isEmpty ? nil : store.search(words)
  }

  private var pages: Bool {
    !follows && words.isEmpty && store.list.value?.nextCursor != nil
  }

  private func matches(_ brand: Brand, products: [String]) -> Bool {
    words.isEmpty
      || ([brand.name] + products).joined(separator: " ").localizedStandardContains(words)
      || lookup?.value?.contains { $0.id == brand.id } == true
  }

  /// What the lookup found on a page this list hasn't loaded.
  private var unlisted: [Brand] {
    let listed = Set(all.map(\.id))
    return lookup?.value?.filter { !listed.contains($0.id) } ?? []
  }

  private var isSearching: Bool {
    switch lookup?.state {
    case .idle, .loading: true
    case .loaded, .empty, .failed, nil: false
    }
  }
}

struct MoreLoading: View {
  var body: some View {
    Section {
      ProgressView()
        .frame(maxWidth: .infinity)
        .listRowSeparator(.hidden)
    }
  }
}

/// Under the rows that did load, which stay.
struct MoreFailure: View {
  let retry: () async -> Void

  var body: some View {
    Section {
      VStack(alignment: .leading, spacing: 8) {
        FailureLine(message: LocalizedStringResource("Couldn’t load the list.", table: "Plan"))
          .typeStyle(.note)

        Button {
          Task { await retry() }
        } label: {
          Text("Try again", tableName: "Brands")
        }
        .buttonStyle(.outline)
        .controlSize(.small)
      }
      .listRowSeparator(.hidden)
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

private let searchPrompt = Text(
  "Brand or product", tableName: "Brands",
  comment: "Placeholder when searching brands and their products.")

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
