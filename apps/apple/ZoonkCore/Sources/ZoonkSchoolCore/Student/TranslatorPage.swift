import Foundation

/// A country's translator into its sign language, which is somebody else's program.
public enum TranslatorPage {
  /// The page it's in: a frame with no origin, so it can't read who's signed in or anything else of
  /// the app. It gets words and says how it's going, by the name in `handler`.
  public static func around(_ translator: String, handler: String) -> String {
    // A string of JSON is one of JavaScript, and its slashes are escaped, so nothing in it ends the
    // script it's in.
    let page = String(decoding: (try? JSONEncoder().encode(translator)) ?? Data(), as: UTF8.self)

    return """
      <!doctype html>
      <meta charset="utf-8">
      <meta name="viewport" content="width=device-width">
      <style>
        html, body, iframe { margin: 0; border: 0; width: 100%; height: 100%; background: transparent; color-scheme: light; }
      </style>
      <iframe referrerpolicy="no-referrer" sandbox="allow-scripts"></iframe>
      <script>
        const frame = document.querySelector("iframe");
        const tell = (news) => webkit.messageHandlers.\(handler).postMessage(String(news));
        addEventListener("message", ({ data, source }) => {
          if (source === frame.contentWindow) tell(data);
        });
        frame.addEventListener("load", () => tell("loaded"));
        window.sign = (words) => frame.contentWindow.postMessage(words, "*");
        frame.srcdoc = \(page);
      </script>
      """
  }

  /// Brazil's, letter for letter the web's `VLIBRAS_PAGE`. Its own rules name the only addresses it
  /// reaches.
  public static let vlibras = #"""
    <!doctype html>
    <html lang="pt-BR">
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: https://vlibras.gov.br https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/; style-src 'unsafe-inline' https://vlibras.gov.br https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/; img-src data: blob: https://vlibras.gov.br https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/; font-src https://vlibras.gov.br https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/; connect-src blob: data: https://vlibras.gov.br https://*.vlibras.gov.br https://cdn.jsdelivr.net/gh/spbgovbr-vlibras/; frame-src https://vlibras.gov.br; worker-src blob:">
    <style>html, body { margin: 0; background: transparent; } #vlibras-access-wrapper { display: none; }</style>
    <body>
    <script>
      const tell = (news) => parent.postMessage(news, "*");
      const wait = (ms) => new Promise((done) => setTimeout(done, ms));
      let words = "";
      let isReady = false;
      const sign = () => isReady && words && window.vlibras.translateAndPlay(words).catch(() => tell("failed"));

      // It asks whoever opens it whether it may measure them. For a student the answer is no, and nobody is asked.
      const kept = { "@vlibras-consent": JSON.stringify({ state: { status: "declined" }, version: 1 }) };
      Object.defineProperty(window, "localStorage", {
        value: {
          getItem: (name) => kept[name] ?? null,
          removeItem: (name) => delete kept[name],
          setItem: (name, value) => (kept[name] = value),
        },
      });

      addEventListener("message", ({ data, source }) => {
        if (source === parent && typeof data === "string") {
          words = data;
          window.vlibras?.setOpen(true);
          sign();
        }
      });

      const start = async () => {
        new window.VLibras.Widget("https://vlibras.gov.br/app");
        while (!window.VLibrasWidget.open) await wait(50);
        window.VLibrasWidget.open();
        while (!window.vlibras) await wait(50);

        const patience = window.vlibras.isPlayingWelcome ? 1200 : 60;
        for (let tries = 0; tries < patience && window.vlibras.status !== "playing"; tries += 1) await wait(50);

        isReady = true;
        tell("signing");
        sign();

        let wasOpen = true;
        setInterval(() => {
          const isOpen = window.vlibras.isOpen !== false;
          if (wasOpen && !isOpen) tell("closed");
          wasOpen = isOpen;
        }, 200);
      };

      const script = document.createElement("script");
      script.src = "https://vlibras.gov.br/app/vlibras-plugin.js";
      script.onload = start;
      script.onerror = () => tell("failed");
      document.head.append(script);
    </script>
    """#
}
