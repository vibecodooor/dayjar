# Dayjar widgets for Mac and iPhone

Native widgets for the Mac desktop and the iPhone Home Screen. They show the question of the day, how full your jar is and which of the last seven days you kept. Once you have answered, the title of today's memory takes the place of the question. A click or tap opens your jar in the browser.

<p>
  <img src="images/medium-question.png" width="364" alt="Medium widget with a full glass jar, 142 memories in 2027 and the question: Who made you laugh today?">
  <img src="images/small-question.png" width="170" alt="Small widget with the question, a small jar and the number 142">
</p>
<p>
  <img src="images/medium-kept.png" width="364" alt="Medium widget after the answer, with the title: The first ride around the block">
  <img src="images/small-kept.png" width="170" alt="Small widget after the answer, with the number 143">
</p>

The images are SwiftUI previews of the widget views with fictional memories. The system controls the final margins, tint and refresh timing.

## Install

Start [Dayjar on your Mac](../../README.md#start-on-your-mac) first. The journal on iPhone is a [Safari web app](../../docs/iphone.md). This separate Xcode project installs the optional widget.

The deployment targets are macOS 14 and iOS 17 or later. Use [Xcode](https://developer.apple.com/xcode/) with Swift 6 and an Apple Account for signing. Both targets build with Xcode 27.3. See [Apple’s membership options](https://developer.apple.com/support/compare-memberships/) for the limits of personal signing.

1. Create `widgets/apple/Local.xcconfig` with your own unique bundle identifier. For example, use

   ```
   DAYJAR_BUNDLE_ID = com.your-name.dayjar
   ```

2. Open `Dayjar.xcodeproj`. Under **Signing & Capabilities**, choose your team for both targets, `Dayjar` and `DayjarWidget`.
3. Choose your Mac or your iPhone as the destination and press **Run**. For a physical iPhone, follow [Apple’s Developer Mode instructions](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device).
4. In the app, enter the address of your Dayjar and press **Connect**. If you are asked for access to your local network, allow it and press **Connect** again if Dayjar is still not reachable.
5. Add a small or medium widget on the device where you installed the companion.

**[Mac](https://support.apple.com/guide/mac-help/mchl52be5da5/mac)** · Control-click the desktop and choose **Edit Widgets → Dayjar**. If the server is on this Mac, keep the default address. Control-click the widget and choose **Edit Widget** to set a different address or language.

**[iPhone](https://support.apple.com/en-us/118610)** · Tap **Copy address** in the companion. Touch and hold the Home Screen, choose **Edit → Add Widget → Dayjar**, then add a size. Touch and hold the widget, choose **Edit Widget** and paste the address. You can choose English or German for each widget.

## Address

| Your setup | Address |
| --- | --- |
| Dayjar on the same Mac | `http://127.0.0.1:4180` |
| Tailscale | `https://your-mac.your-tailnet.ts.net:8443` |
| Home network | `http://your-mac.local:4180` |

Use the full address shown by [Tailscale Serve](../../docs/iphone.md#connect-your-iphone), including any port. Keep access private. Anyone who can reach the server can read and change the jar.

The widget asks for new data about every 30 minutes and right after midnight. The system decides the exact moment. If your computer is off or out of reach, the widget says so and tries again after about 15 minutes.

The system keeps a snapshot of the widget for display. Your question or note title may be visible on screen. The jar illustration shows up to 60 slips. Its colors are decorative because the widget receives a count without the tones of individual notes.

## Development

`Shared/` holds the views, texts and the request that the app and the widget have in common. `project.yml` is the source of the Xcode project. After a change there, run [`xcodegen`](https://github.com/yonaskolb/XcodeGen).

```sh
# Tests
xcodebuild test -project Dayjar.xcodeproj -scheme Dayjar -destination platform=macOS CODE_SIGNING_ALLOWED=NO

# Build for iPhone without signing
xcodebuild -project Dayjar.xcodeproj -scheme Dayjar -destination generic/platform=iOS CODE_SIGNING_ALLOWED=NO build

# Draw the pictures above from the widget views
Tools/render-images.sh
```
