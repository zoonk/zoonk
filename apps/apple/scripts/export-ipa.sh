#!/bin/sh
# Exports a signed archive for the App Store: export-ipa.sh <archive> <profile UUID> <folder>.
set -eu

archive="$1"
profile="${2:?Name the store profile the archive was signed with}"
folder="$3"

rm -rf "$folder"
mkdir -p "$folder"
options="$folder/options.plist"
bundle="$(plutil -extract ApplicationProperties.CFBundleIdentifier raw "$archive/Info.plist")"
team="$(plutil -extract ApplicationProperties.Team raw "$archive/Info.plist")"

# Xcode renumbers a build that clashes with one in the store unless told not to.
cat > "$options" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key><string>app-store-connect</string>
	<key>teamID</key><string>$team</string>
	<key>signingStyle</key><string>manual</string>
	<key>signingCertificate</key><string>Apple Distribution</string>
	<key>provisioningProfiles</key><dict><key>$bundle</key><string>$profile</string></dict>
	<key>manageAppVersionAndBuildNumber</key><false/>
</dict>
</plist>
PLIST

xcodebuild -quiet -exportArchive -archivePath "$archive" -exportPath "$folder" -exportOptionsPlist "$options"

# The app's own entitlements name Apple's development push service, and a store build left on it gets no reminders.
unzip -q "$folder/Zoonk.ipa" -d "$folder/app"
push="$(codesign -d --entitlements - --xml "$folder/app/Payload/Zoonk.app" 2> /dev/null | plutil -extract aps-environment raw - || true)"
rm -rf "$folder/app"

if [ "$push" != production ]; then
  echo "error: this build is signed for ${push:-no} push notifications, not production ones. Check the store profile has Push Notifications." >&2
  exit 1
fi
