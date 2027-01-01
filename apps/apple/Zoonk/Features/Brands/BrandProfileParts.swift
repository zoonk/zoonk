import SwiftUI

enum BrandTab: String, Hashable {
  case lessons, products, jobs, people
}

enum ProductTab: String, Hashable {
  case lessons, updates, jobs, people
}

struct ProfileColumns<Intro: View, Details: View>: View {
  var canSplit = true
  @ViewBuilder let intro: Intro
  @ViewBuilder let details: Details

  var body: some View {
    PaneBeside(isAvailable: canSplit, paneEdge: .trailing) {
      ZoonkList { details }
    } content: { beside in
      ZoonkList {
        intro
        if !beside { details }
      }
      .lonePage(!canSplit)
    }
  }
}

/// A wide page's header: a person's photo, and the room between a mark and the words beside it.
enum ProfileTopMetrics {
  static let photo: CGFloat = 96
  static let gap: CGFloat = 20
}

/// `wide` where a page has a small tablet's room, as main's `sm`, and `phone` where it doesn't or
/// where large text stacks what's side by side.
struct WideOrPhone<Wide: View, Phone: View>: View {
  @Environment(\.stacksContent) private var isStacked
  @ViewBuilder let wide: Wide
  @ViewBuilder let phone: Phone

  var body: some View {
    if isStacked {
      phone
    } else {
      ViewThatFits(in: .horizontal) {
        wide.frame(minWidth: 600, idealWidth: 600, maxWidth: .infinity, alignment: .leading)
        phone
      }
    }
  }
}

/// What a page is about: its mark beside its name and the words about it, level with each other. On
/// a phone the words go under the mark, so they keep the page's width.
struct ProfileTop<Mark: View, Title: View, Words: View>: View {
  var phoneSpacing: CGFloat = 12
  @ViewBuilder let mark: (_ isWide: Bool) -> Mark
  @ViewBuilder let title: Title
  @ViewBuilder let words: Words

  var body: some View {
    WideOrPhone {
      HStack(spacing: ProfileTopMetrics.gap) {
        mark(true)
        VStack(alignment: .leading, spacing: 4) {
          title
          words
        }
      }
    } phone: {
      VStack(alignment: .leading, spacing: phoneSpacing) {
        AccessibilityStack(spacing: 16) {
          mark(false)
          title
        }
        words
      }
    }
  }
}

struct ProfileHeading<Mark: View, Facts: View>: View {
  let name: String
  var verified = false
  var line: String?
  @ViewBuilder let mark: (_ isWide: Bool) -> Mark
  @ViewBuilder let facts: Facts

  var body: some View {
    ProfileTop(mark: mark) {
      HeroTitle(name, verified: verified)
    } words: {
      if let line {
        Text(verbatim: line).typeStyle(.lead).foregroundStyle(.mutedForeground).fixedSize(
          horizontal: false, vertical: true)
      }
      ProfileFacts { facts }
    }
    .listRowSeparator(.hidden).profileHeader()
  }
}

extension View {
  /// The room before the tabs is in the header's own row, so the last fact's 44pt reaches into it.
  func profileHeader() -> some View {
    listBlock().rowInsets(.bottom, 24)
  }
}

/// The quiet row under a name, on as many lines as it takes.
struct ProfileFacts<Content: View>: View {
  @ScaledMetric(relativeTo: .subheadline) private var rowSpacing = 6.0
  @ViewBuilder let content: Content

  var body: some View {
    FlowLayout(spacing: 16, rowSpacing: rowSpacing) {
      ForEach(subviews: content) { fact in
        // Plain words take a tap too, or it would open the link on the line above them.
        fact.contentShape(NearestHitArea()).onTapGesture {}
      }
    }
    .typeStyle(.body).foregroundStyle(.mutedForeground).buttonStyle(.plain)
  }
}

struct ProfileTabs<Selection: Hashable, Items: View>: View {
  let name: String
  @Binding var tab: Selection
  @ViewBuilder let items: Items

  var body: some View {
    PageTabs {
      Picker(selection: $tab) {
        items
      } label: {
        Text(verbatim: name)
      }
      .pickerStyle(.segmented)
    }
    .layoutCellControl("segmented")
    .listBlock().rowInsets(.top, 0)
    .listRowSeparator(.hidden)
  }
}

struct ProfileActions: ToolbarContent {
  let brand: Brand
  var product: ProductSummary?
  let site: URL?
  private var name: String { product?.name ?? brand.name }
  private var path: String {
    "b/\(brand.slug)" + (product.map { "/products/\($0.slug)" } ?? "")
  }
  var body: some ToolbarContent {
    ToolbarItem(placement: .topBarTrailing) {
      FollowButton(brand: brand, product: product).labelStyle(.titleAndIcon)
    }
    ToolbarItem(placement: .topBarTrailing) {
      Menu {
        if let url = URL(string: "https://www.zoonk.com")?.appending(path: path) {
          ShareLink(item: url, subject: Text(verbatim: name), preview: SharePreview(link: name))
        }
        if let site {
          Link(destination: site) {
            Label {
              Text(
                "Go to its own site", tableName: "Brands",
                comment: "Opens the company’s learning site.")
            } icon: {
              Image(systemName: "graduationcap")
            }
          }
        }
      } label: {
        Label {
          Text(
            "More", tableName: "Brands",
            comment: "[other-options] Menu for a brand or product page.")
        } icon: {
          Image(systemName: "ellipsis")
        }
      }
    }
  }
}

/// A fact under a name, its icon as large as the social networks' beside it.
struct ProfileFact<Words: View>: View {
  let icon: Image
  @ViewBuilder let words: Words
  @ScaledMetric(relativeTo: .body) private var side = 16.0

  var body: some View {
    AccessibilityStack(spacing: 6) {
      icon.resizable().scaledToFit().frame(width: side, height: side).accessibilityHidden(true)
      words
    }
  }
}

struct ProfileWebsite: View {
  let url: URL
  var label: String?

  var body: some View {
    Link(destination: url) {
      ProfileFact(icon: Image(systemName: "globe")) {
        Text(
          verbatim: label
            ?? (url.host() ?? url.absoluteString).replacing(#/^www\./#, with: ""))
      }
      .contentShape(NearestHitArea())
    }
  }
}

/// A person's or a company's own addresses, each its network's mark or a globe: one block, so it
/// moves to the next line whole.
struct SocialLinks: View {
  let links: [URL]
  @ScaledMetric(relativeTo: .body) private var side = 16.0

  var body: some View {
    if !links.isEmpty {
      FlowLayout(spacing: 20, rowSpacing: 8) {
        ForEach(links, id: \.self) { url in
          let network = Self.network(url)

          Link(destination: url) {
            (network.map { Image("Brands/\($0.lowercased())") } ?? Image(systemName: "globe"))
              .resizable().scaledToFit().frame(width: side, height: side)
              .contentShape(NearestHitArea())
          }
          .accessibilityLabel(Text(verbatim: network ?? url.host() ?? url.absoluteString))
        }
      }
    }
  }

  static func network(_ url: URL) -> String? {
    switch url.host()?.lowercased().split(separator: ".").suffix(2).joined(separator: ".") {
    case "facebook.com", "fb.com": "Facebook"
    case "github.com": "GitHub"
    case "instagram.com": "Instagram"
    case "linkedin.com": "LinkedIn"
    case "reddit.com": "Reddit"
    case "threads.net", "threads.com": "Threads"
    case "tiktok.com": "TikTok"
    case "x.com", "twitter.com": "X"
    case "youtube.com", "youtu.be": "YouTube"
    default: nil
    }
  }
}

struct ProfileEmpty<Action: View>: View {
  let icon: String
  let title: Text
  var detail: Text?
  @ViewBuilder let action: Action

  var body: some View {
    Section {
      ContentUnavailableView {
        Label {
          title
        } icon: {
          Image(systemName: icon)
        }
      } description: {
        detail
      } actions: {
        action.buttonStyle(.outline)
      }
      .listRowSeparator(.hidden)
    }
  }
}

extension ProfileEmpty where Action == EmptyView {
  init(icon: String, title: Text, detail: Text? = nil) {
    self.init(icon: icon, title: title, detail: detail) {}
  }
}

struct NoPeople: View {
  @Environment(AppRouter.self) private var router
  let brand: Brand
  /// On the page of one of its products, which names whoever says they use it.
  var product: ProductSummary?

  var body: some View {
    ProfileEmpty(
      icon: "person.2",
      title: Text(
        "Nobody here yet", tableName: "Brands", comment: "Empty list of people at a company."),
      detail: detail
    ) {
      // Somebody who works there says so on their own page, which asks a guest to sign in first.
      if brand.kind == .zoonk && product == nil {
        Button {
          router.open(.ownPage())
        } label: {
          Text(
            "Add it to your page", tableName: "Brands",
            comment:
              "Under “People at Acme show up once they add it to their page.”, to somebody who works there: opens the reader's own page."
          )
        }
      }
    }
  }

  private var detail: Text {
    if let product {
      Text(
        "People who use \(product.name) show up once they add it to their page.",
        tableName: "Brands",
        comment: "Under “Nobody here yet”, on a product's page. The value is its name.")
    } else if brand.kind == .company {
      Text(
        "People at \(brand.name) show up once they prove they work here.", tableName: "Brands",
        comment: "Under “Nobody here yet”, on a company's page. The value is the company's name.")
    } else {
      Text(
        "People at \(brand.name) show up once they add it to their page.", tableName: "Brands",
        comment:
          "Under “Nobody here yet”, on the page of a company nobody runs yet. The value is its name."
      )
    }
  }
}

struct CompanyJobs: View {
  @Environment(AppRouter.self) private var router
  @Environment(BrandsStore.self) private var store
  let brand: Brand
  var product: ProductSummary?
  var body: some View {
    let read = store.jobs(brandSlug: brand.slug)
    switch read.state {
    case .loaded(let jobs):
      let shown = jobs.filter { job in product.map { job.productIDs.contains($0.id) } ?? true }
      if shown.isEmpty {
        companyJobs
      } else {
        Section {
          ForEach(shown) { job in
            PageLink(route: .job(slug: job.slug, brandSlug: brand.slug)) {
              ListRow(job.title, descriptionFacts: job.places) {
                EmptyView()
              } trailing: {
                if let team = job.team { Text(verbatim: team).typeStyle(.body) }
              }
            }
          }
        }
      }
    case .empty: empty
    case .failed:
      Section { BrandPageFailure { await read.refresh() } }
    case .idle, .loading:
      Section { ProgressView().frame(maxWidth: .infinity).listRowSeparator(.hidden) }
    }
  }
  /// What the company does hire for, when none of it is about this product.
  private var companyJobs: some View {
    ProfileEmpty(icon: "briefcase", title: noJobs) {
      Button {
        router.open(.brand(slug: brand.slug, tab: .jobs))
      } label: {
        Text(
          "Jobs at \(brand.name)", tableName: "Brands",
          comment: "Opens a company's open jobs. The value is its name.")
      }
    }
  }
  private var noJobs: Text {
    Text("No jobs here yet", tableName: "Brands", comment: "Empty list of jobs.")
  }
  private var empty: some View {
    ProfileEmpty(
      icon: "briefcase",
      title: noJobs,
      detail: Text(
        "Follow \(product?.name ?? brand.name) to hear about the next one.", tableName: "Brands",
        comment: "Under the empty list of jobs, with the brand or product name."))
  }
}

struct BrandPageFailure: View {
  let retry: () async -> Void

  var body: some View {
    PageLoadFailure {
      Label {
        Text("This page didn’t load", tableName: "Brands", comment: "One brand's page didn't load")
      } icon: {
        Image(systemName: "wifi.exclamationmark")
      }
    } description: {
      Text("Check your connection and try again.", tableName: "Brands")
    } retry: {
      await retry()
    }
  }
}
