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
        if let page = store.own.value, page.state == ._public, let share = store.share.value,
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
          let info = VStack(spacing: 14) {
            Text(verbatim: page.name).typeStyle(.sectionTitle)
            if let headline = page.now?.value1 {
              Text(verbatim: headline.title).foregroundStyle(.mutedForeground)
            }
          }
          let actions = VStack(spacing: 12) {
            Text(verbatim: address).typeStyle(.rowTitle).textSelection(.enabled)
            ShareLink(item: url, subject: Text(verbatim: page.name)) {
              Label {
                Text("Share", tableName: "People")
              } icon: {
                Image(systemName: "square.and.arrow.up")
              }
            }.buttonStyle(.mainAction)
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
          GeometryReader { geometry in
            if geometry.size.width > geometry.size.height {
              HStack(spacing: 24) {
                code.frame(maxWidth: geometry.size.width / 2)
                ScrollView {
                  VStack(spacing: 20) {
                    info
                    actions
                  }
                }.frame(maxWidth: .infinity)
              }.frame(maxWidth: .infinity, maxHeight: .infinity)
            } else {
              ScrollView {
                VStack(spacing: 18) {
                  info
                  code.frame(maxWidth: min(geometry.size.width, geometry.size.height * 0.65))
                  actions
                }.frame(maxWidth: .infinity)
              }
            }
          }.padding().multilineTextAlignment(.center)
            .background(CodeBrightness(active: phase == .active))
        } else if store.share.lastReadFailed {
          BrandPageFailure { await store.share.refresh() }
        } else {
          PageLoading()
        }
      }.sheetClose { dismiss() }.toolbarTitleDisplayMode(.inline)
    }.loads(store.share, refreshable: false)
      .onChange(of: store.own.value?.state) { if store.own.value?.state != ._public { dismiss() } }
  }
}

private struct PageCode: View {
  let rows: [String]
  let name: String
  let photo: String?
  var body: some View {
    Canvas { context, size in
      let unit = min(size.width, size.height) / CGFloat(rows.count + 8)
      var ink = Path()
      for (y, row) in rows.enumerated() {
        for (x, bit) in row.utf8.enumerated() where bit == 49 {
          ink.addRect(
            CGRect(x: CGFloat(x + 4) * unit, y: CGFloat(y + 4) * unit, width: unit, height: unit))
        }
      }
      context.fill(ink, with: .color(.black), style: FillStyle(antialiased: false))
    }.background(.white, in: RoundedRectangle(cornerRadius: Radius.xl))
      .overlay {
        GeometryReader { frame in
          AccountAvatar(
            name: name, image: photo, size: min(frame.size.width, frame.size.height) * 0.14
          )
          .overlay { Circle().stroke(.white, lineWidth: 3) }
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
            SubscribeGate(title: Text("Your own page at name.zoonk.me", tableName: "Subscriptions"))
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
      Text("Your own address", tableName: "People", comment: "The web address of your own page."))
  }
}
