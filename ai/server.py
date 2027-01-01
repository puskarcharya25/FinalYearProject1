"""A small local web service around the model. Only the Node server calls it."""
import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from model import Assistant

MAX_BODY = 2_000_000
assistant = Assistant()


def read_request(data):
    message, entries = data["message"], data["entries"]
    if not isinstance(message, str) or not isinstance(entries, list):
        raise ValueError
    for e in entries:
        if not isinstance(e["id"], str) or not isinstance(e["question"], str):
            raise ValueError
    return message[:2000], entries


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body):
        data = json.dumps(body).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self.reply(200, {"ok": True}) if self.path == "/health" else self.reply(404, {"error": "Not found"})

    def do_POST(self):
        if self.path != "/analyze":
            return self.reply(404, {"error": "Not found"})
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= MAX_BODY:
                return self.reply(413, {"error": "Too large"})
            message, entries = read_request(json.loads(self.rfile.read(size)))
        except (ValueError, KeyError, TypeError):
            return self.reply(400, {"error": "Expected a message and entries"})
        self.reply(200, assistant.analyze(message, entries))

    def log_message(self, *args):
        pass  # customer messages stay out of the logs


if __name__ == "__main__":
    host, port = os.environ.get("AI_HOST", "127.0.0.1"), int(os.environ.get("AI_PORT", 8001))
    print(f"Assistant ready on http://{host}:{port}", flush=True)
    ThreadingHTTPServer((host, port), Handler).serve_forever()
