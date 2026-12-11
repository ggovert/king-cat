import base64
import json
import os
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit


class Handler(SimpleHTTPRequestHandler):
    def send_head(self):
        path = urlsplit(self.path).path
        public = {"/", "/index.html", "/style.css", "/app.mjs", "/game.mjs", "/storage.mjs", "/desktop-downloads.mjs",
                  "/companion.html", "/companion.css", "/companion.mjs"}
        if path in public or (path.startswith("/assets/") and path.count("/") == 2 and path.endswith(".webp")):
            return super().send_head()
        if path != "/config.js":
            self.send_error(404)
            return None
        config = {
            "url": os.environ.get("SUPABASE_URL", ""),
            "anonKey": public_key(os.environ.get("SUPABASE_ANON_KEY", "")),
        }
        if not config["url"] and not os.environ.get("SUPABASE_ANON_KEY"):
            return super().send_head()
        script = BytesIO(("window.KC_CONFIG = " + json.dumps(config) + ";").encode())
        self.send_response(200)
        self.send_header("Content-Type", "application/javascript; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(script.getbuffer().nbytes))
        self.end_headers()
        return script


def public_key(value):
    if value.startswith("sb_publishable_"):
        return value
    try:
        payload = value.split(".")[1]
        role = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4))).get("role")
        return value if role == "anon" else ""
    except (IndexError, ValueError, AttributeError):
        return ""


if __name__ == "__main__":
    handler = partial(Handler, directory=Path(__file__).resolve().parent)
    ThreadingHTTPServer(("0.0.0.0", int(os.environ.get("PORT", "8000"))), handler).serve_forever()
