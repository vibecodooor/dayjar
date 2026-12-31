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

The memories in these pictures are fictional.

## Install

You need macOS 14 or iOS 17, [Xcode](https://developer.apple.com/xcode/) 16 or newer and an Apple Account. With a free account the iPhone app stops after seven days, and you install it again from Xcode.

1. Next to this file, create `Local.xcconfig` with an identifier of your own:

   ```
   DAYJAR_BUNDLE_ID = com.your-name.dayjar
   ```

2. Open `Dayjar.xcodeproj`. Under **Signing & Capabilities**, choose your team for both targets, `Dayjar` and `DayjarWidget`.
3. Choose your Mac or your iPhone as the destination and press **Run**. An iPhone needs Developer Mode, under **Settings › Privacy & Security**. With a free account, also trust yourself as the developer under **Settings › General › VPN & Device Management**.
4. In the app, enter the address of your Dayjar and press **Connect**. If you are asked for access to your local network, allow it and press **Connect** again if Dayjar is still not reachable.
5. Add the widget as the app describes. On the iPhone, paste the address into the widget's settings. On the Mac, `http://127.0.0.1:4180` is already filled in.

Each widget has its own address and language, English or German.

## Address

| Your setup | Address |
| --- | --- |
| Dayjar on the same Mac | `http://127.0.0.1:4180` |
| Tailscale | `https://your-mac.your-tailnet.ts.net` |
| Home network | `http://your-mac.local:4180` |

The [main README](../../README.md#iphone) explains how to make Dayjar reachable from your iPhone. Outside your home network the address has to start with `https`.

The widget asks for new data about every 30 minutes and right after midnight. The system decides the exact moment. If your computer is off or out of reach, the widget says so and tries again after about 15 minutes.

The app and the widget don't store your memories. The system keeps the current content of the widget so it can display it.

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
