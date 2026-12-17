#!/bin/sh
# Creates the Xcode project for the iPhone app from capacitor.config.json and the store images in store/out/ios.
# Nothing generated is committed: CI runs this on a Mac runner each build. Run from store/ios on macOS.
set -e
npm i --no-package-lock --no-audit --no-fund
rm -rf ios && npx cap add ios
A=ios/App/App
P() { /usr/libexec/PlistBuddy -c "$1" $A/Info.plist; }
P "Set :CFBundleDisplayName Stillspot"
P "Add :NSLocationWhenInUseUsageDescription string Stillspot uses your location to show places to sleep, water and toilets near you. It stays on your phone."
P "Add :WKAppBoundDomains array"; P "Add :WKAppBoundDomains:0 string stillspot.app"
P "Add :ITSAppUsesNonExemptEncryption bool false"
P "Add :CFBundleLocalizations array"; i=0; for l in en sv de fr nl; do P "Add :CFBundleLocalizations:$i string $l"; i=$((i+1)); done
P "Delete :UISupportedInterfaceOrientations"; P "Add :UISupportedInterfaceOrientations array"; P "Add :UISupportedInterfaceOrientations:0 string UIInterfaceOrientationPortrait"
P "Delete :UISupportedInterfaceOrientations~ipad" || true
# Passkeys and links for stillspot.app (needs apple-app-site-association with the team id on the site).
cat > $A/App.entitlements <<'X'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict><key>com.apple.developer.associated-domains</key><array><string>webcredentials:stillspot.app</string><string>applinks:stillspot.app</string></array></dict></plist>
X
cp ../out/ios/AppIcon-1024.png $A/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png
for f in $A/Assets.xcassets/Splash.imageset/*.png; do cp ../out/ios/Splash-2732.png "$f"; done
npx cap sync ios
