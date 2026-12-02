#!/usr/bin/env python3
"""Local preview server for the prototype.

Same as `python3 -m http.server`, but every response carries
`Cache-Control: no-cache`, so the browser revalidates each file on every load
(unchanged files come back as 304). Without it the browser keeps old copies of
core.js / core.css for a while after they change, and the page mixes old and
new code: huge black dots, stacked labels, or the old demo map.

usage (from the project root):  python3 Code/tools/serve.py [port]   (default 5173)
"""
import functools
import http.server
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent  # Code/


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        '.js': 'text/javascript', '.mjs': 'text/javascript',
        '.json': 'application/json', '.geojson': 'application/geo+json',
        '.woff2': 'font/woff2',
    }

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        super().end_headers()


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 5173
    handler = functools.partial(Handler, directory=str(ROOT))
    try:
        httpd = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    except OSError as error:
        if error.errno != 48 and error.errno != 98:  # EADDRINUSE on macOS / Linux
            raise
        sys.exit(
            f'Port {port} is already in use. A server may already be running: open http://127.0.0.1:{port}/\n'
            f'To restart it, stop the old one first:  kill $(lsof -tiTCP:{port} -sTCP:LISTEN)\n'
            f'Or use another port:  python3 Code/tools/serve.py {port + 1}'
        )
    with httpd:
        print(f'Serving {ROOT} at http://127.0.0.1:{port}/ (no-cache)')
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
