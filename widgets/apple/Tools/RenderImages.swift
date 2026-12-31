import SwiftUI

/// Draws the real widget views into PNG files, without a widget host or a window.
@main
struct RenderImages {
    struct Picture {
        let name: String
        let reading: Reading
        var language = Language.english
        var size = CGSize(width: 170, height: 170)
        var finish = Finish.paper
    }

    static let medium = CGSize(width: 364, height: 170)
    static let longQuestion = "Welche kleine Entscheidung von heute möchtest du dir merken, auch wenn sie dir im Moment noch ganz unwichtig vorkommt?"

    static let published = [
        Picture(name: "small-question", reading: .day(.sample(.english))),
        Picture(name: "small-kept", reading: .day(kept)),
        Picture(name: "small-unreachable", reading: .unreachable),
        Picture(name: "medium-question", reading: .day(.sample(.english)), size: medium),
        Picture(name: "medium-kept", reading: .day(kept), size: medium),
        Picture(name: "medium-unreachable", reading: .unreachable, size: medium),
    ]

    static let kept = Day.sample(.english, kind: .kept, headline: "The first ride around the block", jarCount: 143)

    /// Hard cases that nobody needs on GitHub.
    static let checks = [
        Picture(name: "check-small-de-long-141", reading: .day(.sample(.german, headline: longQuestion)), language: .german, size: CGSize(width: 141, height: 141)),
        Picture(name: "check-medium-de-long-292", reading: .day(.sample(.german, headline: longQuestion)), language: .german, size: CGSize(width: 292, height: 141)),
        Picture(name: "check-small-de-long", reading: .day(.sample(.german, headline: longQuestion)), language: .german),
        Picture(name: "check-medium-de-long", reading: .day(.sample(.german, headline: longQuestion)), language: .german, size: medium),
        Picture(name: "check-medium-endless", reading: .day(.sample(.german, headline: Array(repeating: longQuestion, count: 4).joined(separator: " "))), language: .german, size: medium),
        Picture(name: "check-small-148", reading: .day(.sample(.english)), size: CGSize(width: 148, height: 148)),
        Picture(name: "check-medium-321", reading: .day(kept), size: CGSize(width: 321, height: 148)),
        Picture(name: "check-small-de", reading: .day(.sample(.german)), language: .german),
        Picture(name: "check-medium-de-kept", reading: .day(.sample(.german, kind: .kept, headline: "Die erste Runde um den Block")), language: .german, size: medium),
        Picture(name: "check-small-empty", reading: .day(.sample(.english, jarCount: 0))),
        Picture(name: "check-medium-one", reading: .day(.sample(.english, jarCount: 1)), size: medium),
        Picture(name: "check-small-needs-address", reading: .needsAddress),
        Picture(name: "check-small-needs-address-de-141", reading: .needsAddress, language: .german, size: CGSize(width: 141, height: 141)),
        Picture(name: "check-medium-needs-address-de-292", reading: .needsAddress, language: .german, size: CGSize(width: 292, height: 141)),
        Picture(name: "check-small-tinted", reading: .day(.sample(.english)), finish: .plain),
        Picture(name: "check-medium-tinted", reading: .day(kept), size: medium, finish: .plain),
        Picture(name: "check-small-tinted-unreachable", reading: .unreachable, finish: .plain),
    ]

    @MainActor static func main() throws {
        let arguments = CommandLine.arguments.dropFirst()
        guard let folder = arguments.first else { fatalError("Usage: render-images <folder> [--checks]") }
        for picture in arguments.contains("--checks") ? published + checks : published {
            let renderer = ImageRenderer(content: frame(picture))
            renderer.scale = 3
            guard let image = renderer.cgImage,
                  let png = NSBitmapImageRep(cgImage: image).representation(using: .png, properties: [:])
            else { fatalError("Could not draw \(picture.name)") }
            try png.write(to: URL(filePath: folder).appending(path: "\(picture.name).png"))
        }
    }

    /// WidgetKit adds the margins, the paper and the rounded corners on a device.
    static func frame(_ picture: Picture) -> some View {
        DayjarWidgetView(
            reading: picture.reading,
            language: picture.language,
            size: picture.size.width > 200 ? .medium : .small,
            finish: picture.finish
        )
        .padding(16)
        .frame(width: picture.size.width, height: picture.size.height)
        .background(picture.finish == .paper ? Finish.ground : Color(hex: 0x3A4A5C))
        .clipShape(.rect(cornerRadius: 24, style: .continuous))
        .environment(\.colorScheme, picture.finish == .paper ? .light : .dark)
    }
}
