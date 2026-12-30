import SwiftUI

enum PersonTab: String, CaseIterable {
  case experience, projects, skills, interests

  var title: Text {
    switch self {
    case .experience:
      Text("Experience", tableName: "People", comment: "Jobs and schools on a page.")
    case .projects: Text("Projects", tableName: "People", comment: "Things someone has made.")
    case .skills: Text("Skills", tableName: "People", comment: "What someone can do.")
    case .interests: Text("Interests", tableName: "People", comment: "Things someone likes.")
    }
  }
}

enum PageStep: String, Decodable { case line, photo, work, publish }

enum PageForm: Hashable, Identifiable {
  case details, photo, publish, cv
  case job(String?)
  case school(String?)
  case skill(String?)
  case project(String?)
  case interest(String?)
  case order(PersonTab)
  var id: Self { self }
}

extension PeopleSchema.ProfileBrand {
  var mark: Brand {
    Brand(
      id: slug, slug: slug, name: name, kind: .company, logoURL: logo.flatMap(URL.init(string:)),
      color: color.flatMap(BrandColor.init(hex:)))
  }
}

struct PersonHeader: View {
  let name: String
  let photo: String?
  let headline: PeopleSchema.ProfileHeadline?
  let line: String?
  let place: String?
  let belt: PeopleSchema.ProfileBelt?
  let links: [String]
  /// Their own address, where the way to reach them is.
  var site: PeopleSchema.PageAddress?
  var own: OwnPage?
  var edit: ((PageForm) -> Void)?
  @Environment(AppRouter.self) private var router

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      AccessibilityStack(spacing: 16) {
        if let edit {
          Button {
            edit(.photo)
          } label: {
            avatar
          }.buttonStyle(.plain)
            .accessibilityLabel(
              Text("Your photo", tableName: "People", comment: "Opens the photo editor."))
        } else {
          avatar.accessibilityHidden(true)
        }
        if own?.hasName == false {
          HeroTitle(String(localized: "Your page", table: "People"))
        } else {
          HeroTitle(name)
        }
      }
      VStack(alignment: .leading, spacing: 4) {
        if let headline { PersonHeadline(value: headline) }
        if let line {
          Text(verbatim: line).foregroundStyle(.mutedForeground)
        } else if let edit {
          Button {
            edit(.details)
          } label: {
            Text(
              "Add a line about you", tableName: "People", comment: "Write a short introduction."
            )
            .foregroundStyle(.mutedForeground)
          }.buttonStyle(.plain)
        }
      }.typeStyle(.reading)
      FlowLayout(spacing: 12, rowSpacing: 6) {
        if let own, own.state != ._public {
          Label {
            Text("Only you see this", tableName: "People", comment: "The page is private.")
          } icon: {
            Image(systemName: "lock")
          }
        }
        if let place { Text(verbatim: place) }
        if let belt, let color = ProgressBelt(rawValue: belt.color.rawValue) {
          HStack(spacing: 6) {
            Belt(belt: color).frame(width: 20, height: 16)
            Text(verbatim: "\(String(localized: color.shortTitle)) \(belt.level)")
          }.accessibilityElement(children: .combine)
        }
        if let site, let url = URL(string: site.url) {
          Link(destination: url) {
            Label {
              Text(verbatim: site.label)
            } icon: {
              Image(systemName: "globe")
            }.contentShape(.rect.inset(by: -10))
          }
        }
        SocialLinks(
          links: links.filter { $0.webAddress != site?.url.webAddress }
            .compactMap(URL.init(string:)), inline: true)
        if let addresses = own?.addresses {
          Label {
            Text(verbatim: addresses.page.label)
          } icon: {
            Image(systemName: "at")
          }
          Button {
            router.open(.ownDomain)
          } label: {
            Label {
              FlowLayout(spacing: 8, rowSpacing: 4) {
                if let site = addresses.site?.value1 {
                  Text(verbatim: site.label)
                } else {
                  Text(
                    "Get your own address", tableName: "People",
                    comment: "Set up a personal site address.")
                }
                if addresses.siteState == .needsPlus {
                  Text(
                    "With a subscription", tableName: "People",
                    comment: "The second address requires a subscription."
                  ).typeStyle(.meta)
                }
              }
            } icon: {
              Image(systemName: "globe")
            }.contentShape(.rect.inset(by: -10))
          }.buttonStyle(.plain)
        }
      }.typeStyle(.body).foregroundStyle(.mutedForeground).buttonStyle(.plain)
    }.listBlock().rowInsets(.bottom, 0).listRowSeparator(.hidden)
  }

  private var avatar: some View {
    AccountAvatar(name: name, image: photo, size: 52)
  }
}

struct PersonHeadline: View {
  @Environment(AppRouter.self) private var router
  let value: PeopleSchema.ProfileHeadline
  var hasLink = true
  var body: some View {
    Text(
      "\(value.title) at \(place)", tableName: "People",
      comment: "[job-at-company] Current job title and company or school."
    )
    .tint(Color(.foreground))
    .environment(
      \.openURL,
      OpenURLAction { _ in
        guard let brand = value.brand?.value1 else { return .discarded }
        router.open(.brand(slug: brand.slug))
        return .handled
      })
  }

  private var place: AttributedString {
    var place = AttributedString(value.placeName)
    if hasLink, let brand = value.brand?.value1 {
      place.link = URL(string: "https://zoonk.com")?.appending(path: "b/\(brand.slug)")
      place.underlineStyle = .softLink
    }
    return place
  }
}

protocol ExperienceRole {
  var title: String { get }
  var line: String? { get }
  var isCurrent: Bool { get }
  var isConfirmed: Bool { get }
  var projects: [PeopleSchema.ProjectPicture] { get }
}

extension PeopleSchema.OwnRole: ExperienceRole {}
extension PeopleSchema.ProfileRole: ExperienceRole {}

struct PersonRole: View {
  init(
    _ role: some ExperienceRole, start: Int?, end: Int?, shown: Bool? = nil,
    open: @escaping (String?) -> Void
  ) {
    title = role.title
    line = role.line
    self.start = start
    self.end = end
    current = role.isCurrent
    confirmed = role.isConfirmed
    self.shown = shown ?? true
    pictures = role.projects
    editable = shown != nil
    self.open = open
  }

  let title: String
  let line: String?
  let start: Int?
  let end: Int?
  let current: Bool
  let confirmed: Bool
  let shown: Bool
  let pictures: [PeopleSchema.ProjectPicture]
  let editable: Bool
  let open: (String?) -> Void

  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if editable {
        Button {
          open(nil)
        } label: {
          summary
        }.buttonStyle(.plain)
      } else {
        summary
      }
      if !pictures.isEmpty {
        HorizontalScroll {
          HStack(spacing: 8) {
            ForEach(pictures, id: \.id) { picture in
              Button {
                open(picture.id)
              } label: {
                ProjectImage(url: picture.imageUrl).frame(width: 96, height: 64)
              }.buttonStyle(.plain).accessibilityLabel(Text(verbatim: picture.title))
            }
          }
        }
      }
    }
  }

  private var summary: some View {
    VStack(alignment: .leading, spacing: 6) {
      AccessibilityStack(spacing: 8) {
        HStack(spacing: 6) {
          Text(verbatim: title).typeStyle(.reading.weight(.semibold))
          if confirmed { VerifiedMark() }
          if !shown { HiddenOnPage() }
        }
        Spacer(minLength: 0)
        years.typeStyle(.data).foregroundStyle(.mutedForeground)
      }
      if let line { Text(verbatim: line).typeStyle(.body).foregroundStyle(.mutedForeground) }
    }.frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
  }

  @ViewBuilder private var years: some View {
    if current, let start {
      Text("\(String(start)) – now", tableName: "People", comment: "A current job’s start year.")
    } else if let start, let end, start != end {
      Text(verbatim: "\(start) – \(end)")
    } else if let year = start ?? end {
      Text(verbatim: String(year))
    }
  }
}

struct HiddenOnPage: View {
  var body: some View {
    Image(systemName: "eye.slash").foregroundStyle(.mutedForeground)
      .accessibilityLabel(
        Text(
          "Only you see this", tableName: "People", comment: "This item is hidden from visitors."))
  }
}

/// Over where someone studied, under where they worked: in one line of time a degree reads as one
/// more job.
struct EducationTitle: View {
  static var name: Text {
    Text(
      "Education", tableName: "People",
      comment: "On somebody's page, over the schools and courses, under their jobs.")
  }

  var body: some View {
    SectionTitle(Self.name, role: .section).rowInsets(.top, 24).listRowSeparator(.hidden)
  }
}

struct PlaceRows<Content: View>: View {
  @Environment(AppRouter.self) private var router
  let name: String
  let brand: PeopleSchema.ProfileBrand?
  let school: Bool
  @ViewBuilder let content: Content
  var body: some View {
    HStack(alignment: .top, spacing: 16) {
      if let brand {
        Button {
          router.open(.brand(slug: brand.slug))
        } label: {
          CompanyMark(brand.mark, size: 48)
        }
        .buttonStyle(.plain).accessibilityLabel(Text(verbatim: brand.name))
      } else {
        Image(systemName: school ? "graduationcap" : "briefcase").frame(width: 48, height: 48)
          .background(.muted, in: RoundedRectangle(cornerRadius: Radius.lg)).accessibilityHidden(
            true)
      }
      VStack(alignment: .leading, spacing: 4) {
        if let brand {
          Button {
            router.open(.brand(slug: brand.slug))
          } label: {
            Text(verbatim: brand.name).typeStyle(.body.weight(.medium)).foregroundStyle(
              .mutedForeground)
          }
          .buttonStyle(.plain)
        } else {
          Text(verbatim: name).typeStyle(.body.weight(.medium)).foregroundStyle(.mutedForeground)
        }
        content
      }.frame(maxWidth: .infinity, alignment: .leading)
    }.listRowSeparator(.hidden)
  }
}

struct ProjectImage: View {
  let url: String?
  @Environment(\.imageLoader) private var images
  var body: some View {
    RoundedRectangle(cornerRadius: Radius.xl).fill(.muted)
      .overlay {
        if let url = url.flatMap(URL.init(string:)), let images {
          ArtworkImage(loader: images, token: nil, url: url) { phase in
            if case .loaded(let image) = phase {
              image.resizable().scaledToFill()
            } else {
              Color.clear
            }
          }
        } else {
          Image(systemName: "photo").foregroundStyle(.mutedForeground)
        }
      }.clipShape(RoundedRectangle(cornerRadius: Radius.xl)).accessibilityHidden(true)
  }
}

struct ProjectTile: View {
  let title: String
  let line: String?
  let url: String?
  var body: some View {
    VStack(alignment: .leading, spacing: 8) {
      if let url { ProjectImage(url: url).aspectRatio(3 / 2, contentMode: .fit) }
      Text(verbatim: title).typeStyle(.rowTitle)
      if let line { Text(verbatim: line).foregroundStyle(.mutedForeground).typeStyle(.body) }
    }.frame(maxWidth: .infinity, alignment: .leading).contentShape(.rect)
  }
}

func personSkillName(_ name: String?, _ language: String?) -> String {
  name ?? language.map { Locale.current.languageTitle($0) } ?? ""
}

func personSkillLevel(_ level: String?, _ course: String?) -> String? {
  level ?? course.flatMap(CourseLevel.init(rawValue:)).map { String(localized: $0.localizedTitle) }
}

struct SkillWork: View {
  let pictures: [PeopleSchema.ProjectPicture]
  let brands: [PeopleSchema.ProfileBrand]

  var body: some View {
    let shown = pictures.prefix(3)
    HStack(spacing: 6) {
      ForEach(shown, id: \.id) { picture in
        ProjectImage(url: picture.imageUrl).frame(width: 48, height: 32)
      }
      ForEach(brands.prefix(3 - shown.count), id: \.slug) { brand in
        CompanyMark(brand.mark, size: 32)
      }
    }.accessibilityHidden(true)
  }
}

extension PageSkill {
  var skillFacts: [String] {
    var result = [String]()
    if let level = personSkillLevel(level?.rawValue, courseLevel?.rawValue) { result.append(level) }
    if test != nil {
      result.append(
        String(localized: "Tested", table: "People", comment: "A skill backed by a passed test."))
    } else if let lessons {
      result.append(planLessonCount(lessons.count))
    }
    if let day = test?.testedOn ?? lessons?.finishedOn {
      result.append(PlanDate.format(day, .rowMonth, today: day, year: .always))
    }
    return result
  }
}

struct PersonSkillLabel: View {
  init(_ skill: some PageSkill) {
    name = personSkillName(skill.name, skill.targetLanguage)
    tested = skill.test != nil
    facts = skill.skillFacts
  }

  let name: String
  let tested: Bool
  let facts: [String]

  var body: some View {
    HStack(spacing: 10) {
      if tested {
        Image(systemName: "checkmark").foregroundStyle(.success).accessibilityHidden(true)
      }
      VStack(alignment: .leading, spacing: 4) {
        Text(verbatim: name).typeStyle(.rowTitle)
        if !facts.isEmpty { FactSegments(facts).typeStyle(.meta).foregroundStyle(.mutedForeground) }
      }
    }.frame(maxWidth: .infinity, alignment: .leading)
  }

}

enum InterestKind: String, CaseIterable {
  case read, watch, listen, play
  case activity = "do"
  case use
  var icon: String {
    switch self {
    case .read: "book"
    case .watch: "tv"
    case .listen: "headphones"
    case .play: "puzzlepiece"
    case .activity: "party.popper"
    case .use: "wrench"
    }
  }
  var title: Text {
    switch self {
    case .read:
      Text("Read", tableName: "People", comment: "[read-interest] A kind of interest: books.")
    case .watch: Text("Watch", tableName: "People", comment: "[watch-interest] What you watch.")
    case .listen:
      Text("Listen", tableName: "People", comment: "[listen-interest] What you listen to.")
    case .play: Text("Play", tableName: "People", comment: "[play-interest] What you play.")
    case .activity: Text("Do", tableName: "People", comment: "[do-interest] Activities you do.")
    case .use: Text("Use", tableName: "People", comment: "[use-interest] Things you use.")
    }
  }
}

struct InterestLabel: View {
  let verb: String
  let title: String
  let line: String?
  var body: some View {
    if let kind = InterestKind(rawValue: verb) {
      HStack(spacing: 12) {
        Image(systemName: kind.icon).accessibilityLabel(kind.title)
        VStack(alignment: .leading, spacing: 4) {
          Text(verbatim: title).typeStyle(.rowTitle)
          if let line { Text(verbatim: line).foregroundStyle(.mutedForeground).typeStyle(.meta) }
        }
      }.frame(maxWidth: .infinity, alignment: .leading)
    }
  }
}
