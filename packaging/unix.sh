#!/usr/bin/env bash
set -euo pipefail
mkdir -p dist
case "$(uname -s)" in
 Darwin)
  package=Remoq-macOS-universal
  for target in aarch64-apple-darwin x86_64-apple-darwin; do
    rustup target add "$target"
    cargo build --locked --release --target "$target"
  done
  bin="$package/Remoq.app/Contents/MacOS"
  mkdir -p "$bin"
  for file in desktop remoq; do
    lipo -create target/{aarch64,x86_64}-apple-darwin/release/"$file" -output "$bin/$file"
    codesign --force -s - "$bin/$file"
  done
  cat > "$bin/../Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleName</key><string>Remoq</string>
<key>CFBundleIdentifier</key><string>app.remoq.desktop</string>
<key>CFBundleExecutable</key><string>desktop</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>NSAppleEventsUsageDescription</key><string>Perform individual clicks and text input after your approval.</string>
</dict></plist>
PLIST
  codesign --force -s - "$package/Remoq.app"
  codesign --verify --deep "$package/Remoq.app"
  ;;
 Linux)
  package=Remoq-Linux-x64
  bin="$package"
  cargo build --locked --release
  mkdir -p "$bin"
  cp target/release/{desktop,remoq} "$bin/"
  ;;
 *) exit 1;;
esac
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | "$bin/remoq" agent mcp | grep -q remoq_screenshot
echo '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"remoq_click"}}' | "$bin/remoq" agent mcp | grep -q '"isError":true'
cp README.md SECURITY.md LICENSE "$package/"
tar czf "dist/$package.tar.gz" "$package"
