import Foundation

enum JarClient {
    /// Ephemeral, because Dayjar never stores memories outside the jar.
    private static let session: URLSession = {
        let configuration = URLSessionConfiguration.ephemeral
        configuration.timeoutIntervalForRequest = 10
        return URLSession(configuration: configuration)
    }()

    static func read(_ address: JarAddress?, _ language: Language) async -> Reading {
        guard let address else { return .needsAddress }
        guard let (body, response) = try? await session.data(from: address.widgetEndpoint(language)),
              (response as? HTTPURLResponse)?.statusCode == 200,
              let day = try? JSONDecoder().decode(Day.self, from: body)
        else { return .unreachable }
        return .day(day)
    }
}
