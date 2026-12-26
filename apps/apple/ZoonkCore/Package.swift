// swift-tools-version: 6.2
import PackageDescription

// The app's make targets set it, as they do the project's own SWIFT_TREAT_WARNINGS_AS_ERRORS.
let warnings: [SwiftSetting] =
  Context.environment["ZOONK_WARNINGS_AS_ERRORS"] == "YES" ? [.treatAllWarnings(as: .error)] : []

let sharedSwiftSettings: [SwiftSetting] =
  [
    .enableUpcomingFeature("InferIsolatedConformances"),
    .enableUpcomingFeature("MemberImportVisibility"),
    .enableUpcomingFeature("NonisolatedNonsendingByDefault"),
  ] + warnings

let package = Package(
  name: "ZoonkCore",
  platforms: [.iOS(.v26), .macOS(.v26)],
  products: [
    .library(name: "ZoonkWire", targets: ["ZoonkWire"]),
    .library(name: "ZoonkCore", targets: ["ZoonkCore"]),
    .library(name: "ZoonkSchoolCore", targets: ["ZoonkSchoolCore"]),
  ],
  targets: [
    .target(
      name: "ZoonkWire",
      resources: [.copy("code-languages.json")],
      swiftSettings: sharedSwiftSettings
    ),
    .target(
      name: "ZoonkCore",
      dependencies: ["ZoonkWire"],
      resources: [
        .copy("Activities/map-regions.json"),
        .copy("Listening/note-weights.json"),
      ],
      swiftSettings: sharedSwiftSettings
    ),
    // Only Zoonk School links it.
    .target(
      name: "ZoonkSchoolCore",
      dependencies: ["ZoonkCore"],
      resources: [.copy("Student/vlibras.html")],
      swiftSettings: sharedSwiftSettings
    ),
    .testTarget(
      name: "ZoonkCoreTests",
      dependencies: ["ZoonkCore", "ZoonkWire"],
      swiftSettings: sharedSwiftSettings
    ),
    .testTarget(
      name: "ZoonkSchoolCoreTests",
      dependencies: ["ZoonkCore", "ZoonkSchoolCore"],
      swiftSettings: sharedSwiftSettings
    ),
  ]
)
