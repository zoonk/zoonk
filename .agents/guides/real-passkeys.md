# Real passkeys in the iPhone and Android apps

A passkey belongs to a public address that names the app, which a local server doesn't have, so on a local build the prompt fails. To make and use one:

1. Serve two files at any public HTTPS address, as JSON and without a redirect: `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`, with what the local API answers at the same paths. They name the Debug builds, Android's by this machine's debug key.
2. Start the API with that address: `PASSKEY_RP_ID=<host> pnpm start api mailbox`, then build the app.

## iPhone

For that build only, add `webcredentials:<host>?mode=developer` to the associated domains in `Zoonk/Zoonk.entitlements`, and never commit it. The simulator needs Face ID enrolled.

## Android

`Play_Billing` is the only emulator with a screen lock and a Google account, where Google Password Manager saves passkeys. The account is the owner's: save only this walk's passkeys, and delete them when you're done, and only them.

- Unlock it as it boots, since the launcher stops at a locked screen and the device tool can't start on one: `adb -s <serial> shell wm dismiss-keyguard`, then `input text` with its [PIN](../../apps/android/setup.md#emulators-and-builds) and `input keyevent ENTER`. The system's PIN sheet takes it the same way and is black in pictures. Type only while it's open: over the app, Enter presses whatever has focus.
- Google's sheet closing by itself on "Continue", with a "Sign in required" notification, means the account's login expired. Only the owner can renew it, in a boot that isn't headless. With `RP ID cannot be validated` in `adb logcat -s Auth.Api.Credentials`, Google couldn't read both of the file's relations. It keeps an address's file for up to an hour, so after changing one, use another address.
- Once signed in, the Play Store updates Google's apps until the emulator is full and our app won't install. Test in a headless boot, whose changes are thrown away: turn the store off there (`pm disable-user --user 0 com.android.vending`) and uninstall the largest updates.
- Without that account, boot another emulator headless, which throws its changes away, so there alone a PIN is fine (`locksettings set-pin`). Install a password manager that keeps passkeys on the device and make it the preferred service in Android's "Passwords & passkeys". Google's sample [MyVault](https://github.com/android/identity-samples/tree/main/CredentialProvider/MyVault) also hears that a passkey was deleted, which KeePassDX doesn't. Neither refuses a second passkey for one account.
