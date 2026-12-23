# Setting up app releases

Done once, by the owner or with their go-ahead for each account. Put a value straight from its file into GitHub (`gh secret set <name> --env <environment> < <file>`), never into a chat, a command's text or the repository. Workflow logs are public, so identifiers are secrets too.

## GitHub environments

Both allow deployments from tags matching `v*` only.

| Environment   | Protection                                                                                                                                                                              |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app-testing` | No reviewer, since a build reaches only testers.                                                                                                                                        |
| `app-stores`  | The owner is the required reviewer. "Prevent self-review" stays off, since agents dispatch with the owner's login. "Allow administrators to bypass configured protection rules" is off. |

| Secret                              | Environment                 | Value                                                                                               |
| ----------------------------------- | --------------------------- | --------------------------------------------------------------------------------------------------- |
| `APP_STORE_CONNECT_KEY`             | both, a different key       | The key's `.p8` file as downloaded.                                                                 |
| `APP_STORE_CONNECT_KEY_ID`          | both                        | That key's ID.                                                                                      |
| `APP_STORE_CONNECT_ISSUER_ID`       | both                        | The team's issuer ID.                                                                               |
| `GOOGLE_WORKLOAD_IDENTITY_PROVIDER` | both                        | `projects/<number>/locations/global/workloadIdentityPools/<pool>/providers/<provider>`.             |
| `GOOGLE_SERVICE_ACCOUNT`            | both, a different one       | The service account's email.                                                                        |
| `APPLE_CERTIFICATE_P12`             | `app-testing`               | The Apple Distribution certificate with its private key, exported as `.p12`, in base64.             |
| `APPLE_CERTIFICATE_PASSWORD`        | `app-testing`               | The export's password.                                                                              |
| `APPLE_PROVISIONING_PROFILE`        | `app-testing`               | The App Store Connect profile (`.mobileprovision`), in base64.                                      |
| `ANDROID_UPLOAD_KEYSTORE`           | `app-testing`               | Play's upload keystore, in base64. Its key is named `zoonk-upload` and has the keystore's password. |
| `ANDROID_UPLOAD_KEYSTORE_PASSWORD`  | `app-testing`               | The keystore's password.                                                                            |
| `SENTRY_AUTH_TOKEN`                 | none, it's the repository's | An organization token, which can only upload build files (scope `org:ci`).                          |

## Apple

- **Keys** (App Store Connect, Users and Access, Integrations, team keys): one with the **Developer** role for `app-testing`, which uploads builds and can't submit them, and one with the **App Manager** role for `app-stores`. Never an Admin key.
- **Profile:** type App Store Connect, for `com.zoonk`, with the certificate above, Push Notifications, Sign in with Apple and Associated Domains.
- **TestFlight:** one internal group with automatic distribution, holding whoever tests.

## Google

- In the app's Google Cloud project, enable the Google Play Android Developer API and the IAM Service Account Credentials API.
- **Federated login:** a workload identity pool with an OIDC provider for `https://token.actions.githubusercontent.com`, mapping `google.subject` to `assertion.sub`, with the condition `assertion.repository_id == '924786497'`, this repository's ID, which a renamed or recreated repository can't take over.
- **Two service accounts, neither with a key.** Each grants Workload Identity User to one subject of the pool, so a job outside that environment can't use it: `repo:zoonk/zoonk:environment:app-testing` for the testing one, `repo:zoonk/zoonk:environment:app-stores` for the production one.
- **Play Console, Users and permissions,** for `com.zoonk` only: the testing account gets "View app information" and "Release apps to testing tracks"; the production one gets "View app information" and "Release to production, exclude devices, and use Play App Signing". Play adds "View app quality information" to both, and "Manage policy declarations" and "Manage deep links" to the production one; none of them can be turned off.
- **Publishing overview:** managed publishing is off, or an approved release waits for another click.
- **Internal testing:** a testers' list holding whoever tests.

## What expires

The Apple certificate and profile last a year. Renew both together, before they do: export the new certificate, make a profile with it, and replace the three `APPLE_*` secrets. Builds already in the store keep working.
