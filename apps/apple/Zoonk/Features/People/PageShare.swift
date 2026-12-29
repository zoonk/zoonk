import SwiftUI
import UIKit

struct PageShare: View {
  @Environment(PeopleStore.self) private var store
  @Environment(\.dismiss) private var dismiss
  @Environment(\.scenePhase) private var phase
  @State private var copied = false
  var body: some View {
    NavigationStack {
      Group {
        if let page = store.page, page.state == ._public, let share = store.share.value,
          let url = URL(string: share.address.value1.url)
        {
          let address = share.address.value1.label
          let code = PageCode(
            rows: share.code, name: page.name,
            photo: page.photoState == .shown ? page.photoUrl : nil
          )
          .aspectRatio(1, contentMode: .fit).accessibilityElement(children: .ignore)
          .accessibilityLabel(
            Text(
              "Code for \(address)", tableName: "People", comment: "Scanning opens this address."))
          let info = VStack(spacing: 4) {
            Text(verbatim: page.name).typeStyle(.section)
            if let headline = page.shownNow {
              PersonHeadline(value: headline, hasLink: false).foregroundStyle(.mutedForeground)
            }
          }
          let location = Text(verbatim: address).typeStyle(.rowTitle).textSelection(.enabled)
          GeometryReader { geometry in
            if geometry.size.width > geometry.size.height {
              HStack(spacing: 24) {
                code.frame(maxWidth: geometry.size.width / 2)
                ScrollView {
                  VStack(spacing: 20) {
                    info
                    location
                  }
                }.frame(maxWidth: .infinity)
              }.frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
              ScrollView {
                VStack(spacing: 16) {
                  info
                  code.frame(maxWidth: min(geometry.size.width, geometry.size.height * 0.72))
                  location
                }.frame(maxWidth: .infinity, minHeight: geometry.size.height)
              }.scrollBounceBehavior(.basedOnSize)
            }
          }.padding().multilineTextAlignment(.center)
            .bottomBar {
              ShareLink(item: url, subject: Text(verbatim: page.name)) {
                Label {
                  Text("Share", tableName: "People")
                } icon: {
                  Image(systemName: "square.and.arrow.up")
                }
              }.buttonStyle(.mainAction).barMainAction()
              Button {
                UIPasteboard.general.url = url
                copied = true
              } label: {
                Label {
                  if copied {
                    Text("Copied", tableName: "People", comment: "The address is on the clipboard.")
                  } else {
                    Text("Copy", tableName: "People", comment: "Copy this address.")
                  }
                } icon: {
                  Image(systemName: copied ? "checkmark" : "doc.on.doc")
                }
              }.buttonStyle(.outline)
            }
            .background(CodeBrightness(active: phase == .active))
        } else if store.share.lastReadFailed {
          BrandPageFailure { await store.share.refresh() }
        } else {
          PageLoading()
        }
      }.sheetClose { dismiss() }.toolbarTitleDisplayMode(.inline)
    }.zoonkSheet().loads(store.share, refreshable: false)
      .onChange(of: store.own.value?.state) { if store.own.value?.state != ._public { dismiss() } }
  }
}

private struct PageCode: View {
  let rows: [String]
  let name: String
  let photo: String?
  var body: some View {
    Canvas { context, size in
      let count = rows.count
      let unit = min(size.width, size.height) / CGFloat(count + 4)
      context.scaleBy(x: unit, y: unit)
      context.translateBy(x: 2, y: 2)
      let far = count - 7
      for (x, y) in [(0, 0), (far, 0), (0, far)] {
        let finder = CGRect(x: x, y: y, width: 7, height: 7)
        context.stroke(
          Path(roundedRect: finder.insetBy(dx: 0.5, dy: 0.5), cornerRadius: 1.7),
          with: .color(.black), lineWidth: 1)
        context.fill(
          Path(roundedRect: finder.insetBy(dx: 2, dy: 2), cornerRadius: 0.9),
          with: .color(.black))
      }
      let radius = Int(ceil(Double(count) / 5)) / 2
      let middle = (count / 2 - radius)...(count / 2 + radius)
      var ink = Path()
      for (y, row) in rows.enumerated() {
        for (x, bit) in row.utf8.enumerated() where bit == 49 {
          if (x < 7 && (y < 7 || y >= far)) || (y < 7 && x >= far) { continue }
          if middle.contains(x) && middle.contains(y) { continue }
          let cell = CGRect(x: x, y: y, width: 1, height: 1)
          ink.addRoundedRect(
            in: cell.insetBy(dx: 0.05, dy: 0.05), cornerSize: CGSize(width: 0.3, height: 0.3))
        }
      }
      context.fill(ink, with: .color(.black))
    }.background(.white, in: RoundedRectangle(cornerRadius: Radius.xl))
      .overlay {
        GeometryReader { frame in
          AccountAvatar(
            name: name, image: photo, size: min(frame.size.width, frame.size.height) * 0.14
          )
          .overlay { Circle().stroke(.white, lineWidth: 3) }
          .environment(\.colorScheme, .light)
          .frame(maxWidth: .infinity, maxHeight: .infinity)
        }
      }
  }
}

private struct CodeBrightness: UIViewRepresentable {
  let active: Bool
  func makeUIView(context: Context) -> Holder { Holder() }
  func updateUIView(_ view: Holder, context: Context) { view.active = active }
  static func dismantleUIView(_ view: Holder, coordinator: Void) { view.active = false }

  final class Holder: UIView {
    private static var levels: [UIScreen: (prior: CGFloat, users: Int)] = [:]
    private var held: UIScreen?
    var active = false { didSet { update() } }
    override func didMoveToWindow() {
      super.didMoveToWindow()
      update()
    }
    private func update() {
      let next = active ? window?.windowScene?.screen : nil
      guard held !== next else { return }
      if let held, var level = Self.levels[held] {
        level.users -= 1
        if level.users == 0 {
          if held.brightness == 1 { held.brightness = level.prior }
          Self.levels[held] = nil
        } else {
          Self.levels[held] = level
        }
      }
      held = next
      if let next {
        var level = Self.levels[next] ?? (prior: next.brightness, users: 0)
        level.users += 1
        Self.levels[next] = level
        next.brightness = 1
      }
    }
  }
}

struct PersonDomainScreen: View {
  @Environment(PeopleStore.self) private var store
  var body: some View {
    ZoonkList {
      if let result = store.domain.value {
        Section {
          if let domain = result.domain {
            Text(verbatim: domain.hostname).typeStyle(.rowTitle)
            switch domain.state {
            case .live: Text("Connected", tableName: "People", comment: "Your own address works.")
            case .waiting:
              Text(
                "Waiting for your records", tableName: "People",
                comment: "The address needs DNS records.")
            case .failing:
              Text(
                "Check your records", tableName: "People",
                comment: "The DNS records stopped working.")
            case .removing:
              Text("Removing…", tableName: "People", comment: "Your domain is being disconnected.")
            case .unrecognized: EmptyView()
            }
          }
          if store.own.value?.addresses?.siteState == .needsPlus && result.domain == nil {
            HStack(spacing: 12) {
              Image(systemName: "globe").foregroundStyle(.mutedForeground).markColumn()
                .accessibilityHidden(true)
              VStack(alignment: .leading, spacing: 2) {
                Group {
                  if let site = store.own.value?.addresses?.site?.value1 {
                    Text(verbatim: site.label)
                  } else {
                    Text("Get your own address", tableName: "People")
                  }
                }.typeStyle(.rowTitle)
                Text("With a subscription", tableName: "People").typeStyle(.meta)
                  .foregroundStyle(.mutedForeground)
              }
            }.accessibilityElement(children: .combine).listRowSeparator(.hidden)
            SubscribeGate(title: nil).listRowSeparator(.hidden)
          } else if let url = URL(string: result.manageUrl) {
            Link(destination: url) {
              if result.domain == nil {
                Text(
                  "Connect a domain", tableName: "People",
                  comment: "Connect your own address on the web.")
              } else {
                Text(
                  "Manage domain", tableName: "People",
                  comment: "Manage your site address on the web.")
              }
            }
          }
        }
      } else if store.domain.lastReadFailed {
        MoreFailure { await store.domain.refresh() }
      } else {
        MoreLoading()
      }
    }.loads(store.domain, store.own).navigationTitle(
      Text("Your address", tableName: "People"))
  }
}
