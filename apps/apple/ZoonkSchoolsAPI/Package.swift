// swift-tools-version: 6.2
import PackageDescription

// The app's make targets set it, as they do the project's own SWIFT_TREAT_WARNINGS_AS_ERRORS.
let warnings: [SwiftSetting] =
  Context.environment["ZOONK_WARNINGS_AS_ERRORS"] == "YES" ? [.treatAllWarnings(as: .error)] : []

// copied-on-purpose: SwiftPM reads each manifest alone, so two packages can't share what they depend on.
let package = Package(
  name: "ZoonkSchoolsAPI",
  platforms: [.iOS(.v26)],
  products: [.library(name: "ZoonkSchoolsAPI", targets: ["ZoonkSchoolsAPI"])],
  dependencies: [
    .package(path: "../ZoonkAPI"),
    .package(path: "../ZoonkCore"),
    .package(url: "https://github.com/apple/swift-openapi-runtime", from: "1.13.4"),
    .package(url: "https://github.com/apple/swift-http-types", from: "1.9.0"),
  ],
  targets: [
    .target(
      name: "ZoonkSchoolsAPI",
      dependencies: [
        .product(name: "ZoonkAPI", package: "ZoonkAPI"),
        .product(name: "ZoonkWire", package: "ZoonkCore"),
        .product(name: "OpenAPIRuntime", package: "swift-openapi-runtime"),
        .product(name: "HTTPTypes", package: "swift-http-types"),
      ],
      exclude: ["openapi-generator-config.yaml"],
      swiftSettings: warnings,
      plugins: [.plugin(name: "GeneratedClient", package: "ZoonkAPI")]
    )
  ]
)
