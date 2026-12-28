# The app for the tests: http://localhost:8765/ as travellers get it, and http://localhost:8766/ with every place we know of (base/t), verified or not. The second
# is for checks of what the app answers about a place and how it ranks them: a place hidden today is published the day it is verified, and must be right then.
# `python3 -m http.server` queues only 5 new connections and opens one per file, so with several phones at once some of them hung for half a minute.
import http.server as h, io, json, os, threading
h.ThreadingHTTPServer.request_queue_size = 128
h.SimpleHTTPRequestHandler.protocol_version = 'HTTP/1.1'
h.SimpleHTTPRequestHandler.disable_nagle_algorithm = True  # else each file waits 40 ms
h.SimpleHTTPRequestHandler.log_message = lambda *a: None


class Known(h.SimpleHTTPRequestHandler):
    def send_head(self):
        path = self.path.split('?')[0]; tile = path.startswith('/data/t/') and 'base/t/' + os.path.basename(path)
        if path != '/data/index.json' and not (tile and os.path.exists(tile)): return super().send_head()
        if tile: out = [[*r[:4], {**(r[4] if len(r) > 4 else {}), '_ok': {'by': ['map', 'site'], 't': '2026-12-28'}}, *r[5:]] for r in json.load(open(tile))]  # as if all were verified
        else: out = {'tiles': {f[:-5]: {} for f in os.listdir('base/t')}}
        body = json.dumps(out).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers()
        return io.BytesIO(body)


threading.Thread(target=h.ThreadingHTTPServer(('', 8766), Known).serve_forever, daemon=True).start()
h.ThreadingHTTPServer(('', 8765), h.SimpleHTTPRequestHandler).serve_forever()
