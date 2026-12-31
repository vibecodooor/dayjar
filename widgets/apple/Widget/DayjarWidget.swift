import AppIntents
import SwiftUI
import WidgetKit

@main
struct DayjarWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "dev.dayjar.today", intent: DayjarSettings.self, provider: Provider()) { entry in
            EntryView(entry: entry)
        }
        .configurationDisplayName("Dayjar")
        .description("Shows today’s question and how full your jar is.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

// MARK: Settings

enum WidgetLanguage: String, AppEnum {
    case english = "en"
    case german = "de"

    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Language"
    static let caseDisplayRepresentations: [WidgetLanguage: DisplayRepresentation] = [
        .english: "English",
        .german: "Deutsch",
    ]

    var language: Language { self == .german ? .german : .english }
}

struct DayjarSettings: WidgetConfigurationIntent {
    static let title: LocalizedStringResource = "Dayjar"

    #if os(macOS)
    @Parameter(title: "Address", default: "http://127.0.0.1:4180")
    var address: String?
    #else
    @Parameter(
        title: "Address",
        inputOptions: .init(keyboardType: .URL, capitalizationType: .none, autocorrect: false, smartQuotes: false, smartDashes: false)
    )
    var address: String?
    #endif

    @Parameter(title: "Language", default: .english)
    var language: WidgetLanguage
}

// MARK: Timeline

struct Entry: TimelineEntry {
    let date: Date
    let reading: Reading
    let language: Language
    let address: JarAddress?
}

struct Provider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> Entry {
        Entry(date: .now, reading: .day(.sample(.device)), language: .device, address: nil)
    }

    func snapshot(for settings: DayjarSettings, in context: Context) async -> Entry {
        context.isPreview ? placeholder(in: context) : await entry(for: settings)
    }

    func timeline(for settings: DayjarSettings, in context: Context) async -> Timeline<Entry> {
        let entry = await entry(for: settings)
        // Changed settings start a new timeline, so a missing address needs no retry.
        let policy: TimelineReloadPolicy = entry.reading == .needsAddress
            ? .never
            : .after(RefreshSchedule.next(after: entry.date, isReachable: entry.reading != .unreachable))
        return Timeline(entries: [entry], policy: policy)
    }

    private func entry(for settings: DayjarSettings) async -> Entry {
        let address = settings.address.flatMap(JarAddress.init)
        let language = settings.language.language
        return Entry(date: .now, reading: await JarClient.read(address, language), language: language, address: address)
    }
}

// MARK: View

private struct EntryView: View {
    let entry: Entry

    @Environment(\.widgetFamily) private var family
    @Environment(\.widgetRenderingMode) private var renderingMode
    @Environment(\.showsWidgetContainerBackground) private var showsPaper

    var body: some View {
        DayjarWidgetView(
            reading: entry.reading,
            language: entry.language,
            size: family == .systemMedium ? .medium : .small,
            finish: renderingMode == .fullColor && showsPaper ? .paper : .plain
        )
        .containerBackground(Finish.ground, for: .widget)
        .widgetURL(entry.address?.tapURL)
    }
}
