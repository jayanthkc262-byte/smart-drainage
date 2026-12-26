"""Serve only the static dashboard over loopback. The browser reads the USB port."""
import functools
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import sys
import webbrowser

if __name__ == "__main__":
    assets = Path(__file__).resolve().parents[1] / "DrainWatch"
    route = "index.html#map" if "--map" in sys.argv else ("index.html" if "--demo" in sys.argv else "device.html")
    handler = functools.partial(SimpleHTTPRequestHandler, directory=str(assets))
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server:
        address = f"http://127.0.0.1:{server.server_port}/{route}"
        print("Open this address in Chrome on this laptop", address, flush=True)
        print("Keep this window open. Ctrl+C stops the local server.", flush=True)
        if "--no-browser" not in sys.argv:
            webbrowser.open(address)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
