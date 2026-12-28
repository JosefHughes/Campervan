# The app for the tests: http://localhost:8765/ as travellers get it, and http://localhost:8766/ with every place we know of (base/t), verified or not. The second
# is for checks of what the app answers about a place and how it ranks them: a place hidden today is published the day it is verified, and must be right then.
# `python3 -m http.server` queues only 5 new connections and opens one per file, so with several phones at once some of them hung for half a minute.
import http.server as h, io, json, os, threading
h.ThreadingHTTPServer.request_queue_size = 128
h.SimpleHTTPRequestHandler.protocol_version = 'HTTP/1.1'
h.SimpleHTTPRequestHandler.disable_nagle_algorithm = True  # else each file waits 40 ms
h.SimpleHTTPRequestHandler.log_message = lambda *a: None


class Known(h.SimpleHTTPRequestHandler):
    def translate_path(self, path): return super().translate_path(path.replace('/data/t/', '/base/t/', 1))

    def send_head(self):
        if self.path.split('?')[0] != '/data/index.json': return super().send_head()
        body = json.dumps({'tiles': {f[:-5]: {} for f in os.listdir('base/t')}}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.send_header('Content-Length', str(len(body))); self.end_headers()
        return io.BytesIO(body)


threading.Thread(target=h.ThreadingHTTPServer(('', 8766), Known).serve_forever, daemon=True).start()
h.ThreadingHTTPServer(('', 8765), h.SimpleHTTPRequestHandler).serve_forever()
