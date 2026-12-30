import SwiftUI

enum BrandTab: String, Hashable {
  case courses, products, jobs, people
}

enum ProductTab: String, Hashable {
  case about, updates, jobs, people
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

struct ProfileHeading<Mark: View, Facts: View>: View {
  let name: String
  var verified = false
  var line: String?
  @ViewBuilder let mark: Mark
  @ViewBuilder let facts: Facts

  var body: some View {
    VStack(alignment: .leading, spacing: 12) {
      AccessibilityStack(spacing: 16) {
        mark
        HStack(spacing: 8) {
          HeroTitle(name)
          if verified { VerifiedMark() }
        }.accessibilityElement(children: .combine)
      }
      if let line {
        Text(verbatim: line).typeStyle(.lead).foregroundStyle(.mutedForeground).fixedSize(
          horizontal: false, vertical: true)
      }
      ProfileFacts { facts }
    }
    .listRowSeparator(.hidden).listBlock()
  }
}

/// The quiet row under a name, on as many lines as it takes. Each fact is 44pt tall, and two lines
/// share the blank part of that: the lower one lies over it, so a tap on a fact's words is its own.
struct ProfileFacts<Content: View>: View {
  @ScaledMetric(relativeTo: .subheadline) private var line = 20.0
  @ViewBuilder let content: Content

  var body: some View {
    FlowLayout(spacing: 16, rowSpacing: line + 12 - max(line, minimumRowHeight)) {
      ForEach(subviews: content) { fact in fact.frame(minHeight: minimumRowHeight) }
    }
    .padding(.top, -8)
    .labelStyle(FactLabelStyle())
    .typeStyle(.body).foregroundStyle(.mutedForeground).buttonStyle(.plain)
  }
}

/// In a list row the system draws a label's mark bigger, and further from its words, than the social
/// icons beside it.
struct FactLabelStyle: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    AccessibilityStack(spacing: 6) {
      configuration.icon.accessibilityHidden(true)
      configuration.title
    }
  }
}

extension View {
  /// The whole height of a fact takes the tap, where only what's drawn would.
  func factPressArea() -> some View {
    frame(minHeight: minimumRowHeight).contentShape(.rect)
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
    .listBlock()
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

struct ProfileWebsite: View {
  let url: URL
  var label: String?

  var body: some View {
    Link(destination: url) {
      Label {
        Text(
          verbatim: label
            ?? (url.host() ?? url.absoluteString).replacing(#/^www\./#, with: ""))
      } icon: {
        Image(systemName: "globe")
      }
      .factPressArea()
    }
  }
}

/// A person's or a company's own addresses, each its network's mark or a globe: one block, so it
/// moves to the next line whole. Each takes half the room to the next, so a tap opens the nearest.
struct SocialLinks: View {
  let links: [URL]
  @ScaledMetric(relativeTo: .body) private var side = 16.0
  private let gap = 20.0

  var body: some View {
    if !links.isEmpty {
      FlowLayout(spacing: 0) {
        ForEach(links, id: \.self) { url in
          Link(destination: url) {
            mark(url).frame(width: side, height: side).frame(width: side + gap).factPressArea()
          }
        }
      }
      .padding(.horizontal, -gap / 2)
    }
  }

  @ViewBuilder private func mark(_ url: URL) -> some View {
    if let name = Self.network(url) {
      Image("Brands/\(name.lowercased())").resizable().scaledToFit()
        .accessibilityLabel(Text(verbatim: name))
    } else {
      Image(systemName: "globe").resizable().scaledToFit()
        .accessibilityLabel(Text(verbatim: url.host() ?? url.absoluteString))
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

struct NoCourses: View {
  var body: some View {
    ProfileEmpty(
      icon: "book",
      title: Text("No courses yet", tableName: "Brands", comment: "A brand without courses."))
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
