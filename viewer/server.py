"""Local server for the Forma GT studio viewer.

Serves the Forma folder and accepts POST /save?name=xxx.png|.jpg|.webm (a data URL in
the body) so renders taken in the viewer land in Forma/renders/.
Run from anywhere:  python viewer/server.py   then open http://localhost:8765/
"""
import base64, http.server, os, re, socketserver, urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "renders")
PORT = 8765


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **kw):
        super().__init__(*a, directory=ROOT, **kw)

    def do_POST(self):
        u = urllib.parse.urlparse(self.path)
        if u.path != "/save":
            self.send_error(404); return
        name = urllib.parse.parse_qs(u.query).get("name", ["render.png"])[0]
        name = re.sub(r"[^A-Za-z0-9_.-]", "_", name)
        if not name.endswith((".png", ".jpg", ".webm")):
            name += ".png"
        body = self.rfile.read(int(self.headers.get("Content-Length", 0))).decode()
        data = base64.b64decode(body.split(",", 1)[1])
        os.makedirs(OUT, exist_ok=True)
        with open(os.path.join(OUT, name), "wb") as f:
            f.write(data)
        self.send_response(200); self.end_headers(); self.wfile.write(b"ok")

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


if __name__ == "__main__":
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as s:
        print(f"Forma GT: http://localhost:{PORT}/")
        s.serve_forever()
