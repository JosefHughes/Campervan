# The app on http://localhost:8765/ for the tests. `python3 -m http.server` queues only 5 new connections and opens one per file,
# so with several phones at once some of them hung for half a minute.
import http.server as h
h.ThreadingHTTPServer.request_queue_size = 128
h.SimpleHTTPRequestHandler.protocol_version = 'HTTP/1.1'
h.SimpleHTTPRequestHandler.disable_nagle_algorithm = True  # else each file waits 40 ms
h.SimpleHTTPRequestHandler.log_message = lambda *a: None
h.ThreadingHTTPServer(('', 8765), h.SimpleHTTPRequestHandler).serve_forever()
