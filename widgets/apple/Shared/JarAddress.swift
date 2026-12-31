import Foundation

/// The web address where this device reaches Dayjar.
struct JarAddress: Equatable, Sendable {
    static let thisMac = "http://127.0.0.1:4180"

    let url: URL

    /// Accepts what people type or paste, such as `your-mac.local:4180`.
    init?(_ text: String) {
        let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
        let hasScheme = trimmed.contains("://")
        guard var parts = URLComponents(string: hasScheme ? trimmed : "http://\(trimmed)"),
              let host = parts.host, !host.isEmpty
        else { return nil }
        if !hasScheme, !Self.isLocal(host) { parts.scheme = "https" }
        guard let scheme = parts.scheme?.lowercased(), ["http", "https"].contains(scheme) else { return nil }
        parts.scheme = scheme
        parts.query = nil
        parts.fragment = nil
        while parts.path.hasSuffix("/") { parts.path.removeLast() }
        guard let url = parts.url else { return nil }
        self.url = url
    }

    private static func isLocal(_ host: String) -> Bool {
        let isIPv4 = host.allSatisfy { $0.isNumber || $0 == "." }
        return isIPv4 || !host.contains(".") || host.lowercased().hasSuffix(".local")
    }

    func widgetEndpoint(_ language: Language) -> URL {
        url.appending(path: "api/widget").appending(queryItems: [.init(name: "lang", value: language.rawValue)])
    }

    // MARK: Tap on a widget

    /// Opens the host app, because a widget can't open the browser itself.
    var tapURL: URL? {
        var parts = URLComponents()
        parts.scheme = "dayjar"
        parts.host = "open"
        parts.queryItems = [.init(name: "address", value: url.absoluteString)]
        return parts.url
    }

    init?(tapURL: URL) {
        guard tapURL.scheme == "dayjar", tapURL.host() == "open",
              let items = URLComponents(url: tapURL, resolvingAgainstBaseURL: false)?.queryItems,
              let address = items.first(where: { $0.name == "address" })?.value
        else { return nil }
        self.init(address)
    }
}
