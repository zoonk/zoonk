// swift-tools-version: 6.2
import PackageDescription

// The app's make targets set it, as they do the project's own SWIFT_TREAT_WARNINGS_AS_ERRORS.
let warnings: [SwiftSetting] =
  Context.environment["ZOONK_WARNINGS_AS_ERRORS"] == "YES" ? [.treatAllWarnings(as: .error)] : []

let package = Package(
  name: "ZoonkAPI",
  platforms: [.iOS(.v26)],
  products: [.library(name: "ZoonkAPI", targets: ["ZoonkAPI"])],
  dependencies: [
    .package(path: "../ZoonkCore"),
    .package(url: "https://github.com/apple/swift-openapi-generator", exact: "1.14.4"),
    .package(url: "https://github.com/apple/swift-openapi-runtime", from: "1.13.4"),
    .package(url: "https://github.com/apple/swift-http-types", from: "1.8.0"),
  ],
  targets: [
    .target(
      name: "ZoonkAPI",
      dependencies: [
        .product(name: "ZoonkWire", package: "ZoonkCore"),
        .product(name: "OpenAPIRuntime", package: "swift-openapi-runtime"),
        .product(name: "HTTPTypes", package: "swift-http-types"),
      ],
      swiftSettings: warnings,
      plugins: [.plugin(name: "GenerateAPIClient")]
    ),
    .executableTarget(name: "GenerateSplitSources", swiftSettings: warnings),
    .plugin(
      name: "GenerateAPIClient",
      capability: .buildTool(),
      dependencies: [
        "GenerateSplitSources",
        .product(name: "swift-openapi-generator", package: "swift-openapi-generator"),
      ]
    ),
  ]
)
