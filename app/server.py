import hashlib
import hmac
import json
import logging
import os
import pathlib
import time

from aiohttp import web

from app import ai
from app.db import DB

STATIC = pathlib.Path(__file__).parent / "static"
COOKIE = "gym"


def build_id(pattern: str) -> str:
    h = hashlib.sha256()
    for p in sorted(STATIC.glob(pattern)):
        if p.is_file():
            h.update(p.name.encode() + p.read_bytes())
    return h.hexdigest()[:10]


def make_app(db_path: str, password: str, secret: str, secure: bool = True) -> web.Application:
    if not password or not secret:
        raise SystemExit("Задай GYM_PASSWORD і GYM_SECRET")
    db = DB(db_path)
    library = json.loads((STATIC / "exercises.json").read_text())
    token = hmac.new(secret.encode(), b"gym:" + password.encode(), hashlib.sha256).hexdigest()
    fails: list[float] = []
    sw = (STATIC / "sw.js").read_text().replace("__V__", build_id("*")).replace("__ART__", build_id("art/*")) \
        .replace("__LIST__", json.dumps([f"art/{p.name}" for p in sorted((STATIC / "art").glob("*.svg"))]))

    def authed(req) -> bool:
        return hmac.compare_digest(req.cookies.get(COOKIE, "").encode(), token.encode())

    @web.middleware
    async def guard(req, handler):
        if req.path.startswith("/gym/api/") and req.path != "/gym/api/login" and not authed(req):
            return web.json_response({"error": "auth"}, status=401)
        resp = await handler(req)
        resp.headers["X-Content-Type-Options"] = "nosniff"
        resp.headers["Referrer-Policy"] = "same-origin"
        if not req.path.startswith("/gym/art/"):
            resp.headers["Cache-Control"] = "no-cache"
        return resp

    async def login(req):
        now = time.monotonic()
        fails[:] = [t for t in fails if now - t < 300]
        if len(fails) >= 10:
            return web.json_response({"error": "Забагато спроб, зачекай 5 хвилин"}, status=429)
        body = await req.json()
        if not hmac.compare_digest(str(body.get("password", "")).encode(), password.encode()):
            fails.append(now)
            return web.json_response({"error": "Пароль не підходить"}, status=403)
        r = web.json_response({"ok": True})
        r.set_cookie(COOKIE, token, max_age=400 * 86400, httponly=True, secure=secure, samesite="Strict", path="/gym/")
        return r

    async def sync(req):
        body = await req.json()
        try:
            return web.json_response(db.sync(int(body.get("since", 0)), list(body.get("changes", []))))
        except (ValueError, TypeError, AttributeError):
            return web.json_response({"error": "bad request"}, status=400)

    async def ask(req):
        b = await req.json()
        if not isinstance(b, dict):
            return web.json_response({"error": "bad request"}, status=400)
        return web.json_response(await ai.ask(db, library, b))

    async def export(req):
        return web.json_response(db.sync(0, []), headers={"Content-Disposition": 'attachment; filename="gym.json"'},
                                 dumps=lambda o: json.dumps(o, ensure_ascii=False, indent=1))

    async def sw_js(req):
        return web.Response(text=sw, content_type="text/javascript")

    async def index(req):
        return web.FileResponse(STATIC / "index.html")

    async def root(req):
        raise web.HTTPFound("/gym/")

    app = web.Application(middlewares=[guard], client_max_size=8 * 1024 * 1024)
    app["db"] = db
    app.add_routes([web.get("/gym", root), web.get("/gym/", index), web.get("/gym/sw.js", sw_js),
                    web.post("/gym/api/login", login), web.post("/gym/api/sync", sync), web.post("/gym/api/ask", ask),
                    web.get("/gym/api/export", export), web.static("/gym", STATIC)])
    return app


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO)
    web.run_app(make_app(os.getenv("GYM_DB", "gym.db"), os.getenv("GYM_PASSWORD", ""), os.getenv("GYM_SECRET", ""),
                         secure=not os.getenv("GYM_INSECURE")),
                host="127.0.0.1", port=int(os.getenv("GYM_PORT", "8091")), access_log=None)
