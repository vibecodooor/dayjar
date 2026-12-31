import SwiftUI
import WidgetKit

/// Carries the widget. It also asks for access to the local network, which a widget
/// can't do itself, and passes a tap on the widget on to the browser.
@main
struct DayjarApp: App {
    var body: some Scene {
        #if os(macOS)
        Window("Dayjar", id: "setup") { SetupView().frame(width: 440, height: 500) }
            .windowResizability(.contentSize)
        #else
        WindowGroup { SetupView() }
        #endif
    }
}

struct SetupView: View {
    #if os(macOS)
    @AppStorage("address") private var address = JarAddress.thisMac
    #else
    @AppStorage("address") private var address = ""
    #endif
    @State private var reading: Reading?
    @State private var isConnecting = false
    @Environment(\.openURL) private var openURL
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(verbatim: "Dayjar").font(.display(40)).foregroundStyle(Finish.paper.ink)
                preview
                connection
                if case .day = reading { steps }
            }
            .padding(24)
            .frame(maxWidth: 440, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .foregroundStyle(Finish.paper.ink)
        .background(Finish.ground)
        .tint(Finish.paper.accent)
        .environment(\.colorScheme, .light)
        .onChange(of: scenePhase) {
            // The first request fails while the system still asks for access to the local network.
            if scenePhase == .active, reading == .unreachable { connect() }
        }
        .onOpenURL { url in
            guard let jar = JarAddress(tapURL: url) else { return }
            openURL(jar.url)
            WidgetCenter.shared.reloadAllTimelines()
        }
    }

    private var preview: some View {
        DayjarWidgetView(reading: reading ?? .day(.sample(.device)), language: .device, size: .medium, finish: .paper)
            .padding(16)
            .frame(height: 158)
            .background(.white.opacity(0.56), in: .rect(cornerRadius: 24, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: 24, style: .continuous).strokeBorder(Color(hex: 0xDCD8CF))
            }
    }

    private var connection: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Address of your Dayjar").font(.system(size: 13)).foregroundStyle(Finish.paper.muted)
            HStack(spacing: 8) {
                TextField("Address of your Dayjar", text: $address, prompt: Text(verbatim: "https://your-mac.your-tailnet.ts.net"))
                    .textFieldStyle(.plain)
                    .autocorrectionDisabled()
                    #if os(iOS)
                    .textInputAutocapitalization(.never)
                    .keyboardType(.URL)
                    #endif
                    .padding(.horizontal, 12)
                    .frame(height: 44)
                    .background(.white, in: .rect(cornerRadius: 12))
                    .onSubmit(connect)
                Button("Connect", action: connect)
                    .buttonStyle(.plain)
                    .fontWeight(.medium)
                    .foregroundStyle(.white)
                    .padding(.horizontal, 16)
                    .frame(height: 44)
                    .background(Finish.paper.accent, in: .rect(cornerRadius: 12))
                    .contentShape(.rect)
                    .opacity(canConnect ? 1 : 0.5)
                    .disabled(!canConnect)
            }
            .font(.system(size: 15))
        }
    }

    private var canConnect: Bool { !isConnecting && JarAddress(address) != nil }

    private var steps: some View {
        VStack(alignment: .leading, spacing: 12) {
            #if os(macOS)
            Text("Control-click the desktop, choose Edit Widgets and add Dayjar.")
            Text("To change the address or language, Control-click the widget and choose Edit Widget.")
            #else
            Text("Touch and hold the Home Screen, tap Edit, then Add Widget, and choose Dayjar.")
            Text("Touch and hold the widget, tap Edit Widget and paste the address. You can also choose the language there.")
            Button("Copy address") { UIPasteboard.general.string = address }
                .fontWeight(.medium)
                .frame(minHeight: 44)
            #endif
        }
        .font(.system(size: 15))
        .fixedSize(horizontal: false, vertical: true)
    }

    private func connect() {
        guard canConnect, let jar = JarAddress(address) else { return }
        address = jar.url.absoluteString
        isConnecting = true
        Task {
            reading = await JarClient.read(jar, .device)
            isConnecting = false
            WidgetCenter.shared.reloadAllTimelines()
        }
    }
}
