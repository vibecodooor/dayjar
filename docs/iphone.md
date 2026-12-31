[Dayjar](../README.md) / iPhone and Mac

# Take your jar with you

The iPhone journal is a web app. Your Mac keeps the database, and your phone opens the same jar. You only need Xcode if you choose to build the native widgets.

<p align="center">
  <img src="images/iphone-today.png" width="31%" alt="Writing a reflection in Today">
  <img src="images/iphone-kept.png" width="31%" alt="The note is saved and the count has gone up by one">
  <img src="images/iphone-memory.png" width="31%" alt="Reading a note from the first of January">
</p>

## Connect your iPhone

Start with [Dayjar running on your Mac](../README.md#start-on-your-mac). The address `127.0.0.1` always points to the device you are holding. On your iPhone, use a private HTTPS address for the Mac instead.

One option is [Tailscale Serve](https://tailscale.com/docs/reference/tailscale-cli/serve). **Dayjar has no login.** Only give access to people and devices you trust with every entry. Check the [access rules](https://tailscale.com/docs/features/access-control) on a shared network before proceeding. Keep this service off the public internet.

1. Connect the Mac and iPhone to your private Tailscale network. Enable the Tailscale CLI on the Mac.
2. In a second Terminal window, check for existing services with `tailscale serve status`. If HTTPS port 8443 is free, run

   ```sh
   tailscale serve --bg --https=8443 http://127.0.0.1:4180
   ```

3. Follow any HTTPS setup instructions Tailscale prints. Copy the full **HTTPS URL**, including the port, into Safari on the iPhone. Confirm that you see the same jar.
4. To use the same address for links copied on the Mac, stop the first `npm start` with Control-C. In the Dayjar folder, restart it with your actual URL in place of this example.

   ```sh
   DAYJAR_PUBLIC_URL="https://your-mac.your-tailnet.ts.net:8443" npm start
   ```

To stop just this share later, use `tailscale serve --https=8443 off` with the port you chose.

## Add Dayjar to the Home Screen

Open your private HTTPS link in Safari. Choose **Share → Add to Home Screen**, turn on **Open as Web App**, then tap **Add**. Depending on your Safari layout, **Share** may be in the page menu. If the action is missing, choose **Edit Actions**. [Apple’s illustrated guide](https://support.apple.com/guide/iphone/open-as-web-app-iphea86e5236/27/ios/27)

Launch Dayjar from its icon. Choose **EN** or **DE**, write a line, then tap **Fold into jar**. Open **Jar** on the Mac to see it there too.

## Add a widget

The Home Screen icon opens the full journal. A widget also shows a glimpse of the day. A question or a note title can be visible to anyone looking at the screen.

- **Native iPhone or Mac widget** · Follow the [WidgetKit build and setup guide](../widgets/apple/README.md). Use your private HTTPS address on iPhone.
- **iPhone without Xcode** · Use the [Scriptable](https://apps.apple.com/app/scriptable/id1405459188) version below.
- **Mac menu bar** · Use the [SwiftBar plug-in](#mac-menu-bar).

### Scriptable on iPhone

1. Install Scriptable. Open Dayjar on your iPhone at the private address and select your preferred language.
2. Tap the chain icon, choose **iPhone**, then **Copy widget script**. The address and language are already filled in.
3. Create a script called **Dayjar** in Scriptable, paste the code and run it once. Allow access to your Dayjar address if asked.
4. Touch and hold the Home Screen. Choose **Edit → Add Widget → Scriptable**. Add a small or medium widget.
5. Touch and hold it, tap **Edit Widget**, then select **Dayjar** as the script. [Apple’s widget guide](https://support.apple.com/en-us/118610)

![The iPhone setup sheet in Dayjar, including the Scriptable preview](images/connect-iphone.png)

The seven dots show the last week. The [script](../widgets/ios-scriptable/DayjarWidget.js) requests a refresh after 20 minutes. iOS chooses the actual time.

### Mac menu bar

Install [SwiftBar](https://swiftbar.app/) or [xbar](https://xbarapp.com/). Copy [dayjar.5m.sh](../widgets/macos-menubar/dayjar.5m.sh) into its plug-in folder and make it executable. For SwiftBar, **Connect → Mac** in Dayjar prepares the command for you. Refresh the plug-ins.

An open circle means you can still write today. A filled one means you’ve kept a moment. The menu shows the headline, the last seven days and a link back to Dayjar.

## If the jar is missing

- **Safari cannot connect** · Check that the Mac is awake, `npm start` is running and both devices are connected. Open the full HTTPS address in Safari before trying the widget.
- **The app opens but entries are missing** · The interface can load from cache. Reading and saving require a connection to the Mac. Check that you started Dayjar with your usual data directory.
- **The widget shows an older question** · Open Dayjar to see the latest entry. If you changed the server address or language, update the native widget settings or copy the Scriptable script again.
