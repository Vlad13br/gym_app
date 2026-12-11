import time
import pytest

from app import ai
from app.db import DB
from app.server import make_app

LIB = [{"id": "bench", "name": "Жим", "group": "Груди", "kind": "w", "muscles": "середина грудей", "main": ["ch-mid"], "help": ["tri-lat"]},
       {"id": "squat", "name": "Присід", "group": "Ноги", "kind": "w", "muscles": "ноги"}]


def rec(id="1", updated=1, kind="workout", deleted=False, **data):
    return {"kind": kind, "id": id, "data": data, "updated": updated, "deleted": deleted}


@pytest.fixture
async def cli(aiohttp_client):
    return await aiohttp_client(make_app(":memory:", "pass", "secret", secure=False))


async def login(cli):
    return await cli.post("/gym/api/login", json={"password": "pass"})


@pytest.mark.parametrize("m,p", [("post", "sync"), ("post", "ask"), ("get", "export")])
async def test_api_closed(cli, m, p):
    assert (await getattr(cli, m)(f"/gym/api/{p}")).status == 401


async def test_wrong_password_and_limit(cli):
    for _ in range(10):
        assert (await cli.post("/gym/api/login", json={"password": "ні"})).status == 403
    assert (await login(cli)).status == 429


async def test_login_and_sync(cli):
    r = await login(cli)
    assert r.status == 200 and "HttpOnly" in r.headers["Set-Cookie"] and "Strict" in r.headers["Set-Cookie"]
    r = await (await cli.post("/gym/api/sync", json={"since": 0, "changes": [rec(a=1)]})).json()
    assert r["seq"] == 1 and r["changes"][0]["data"] == {"a": 1}
    assert (await cli.post("/gym/api/sync", json={"changes": [{"kind": "evil"}]})).status == 400


async def test_pages_open(cli):
    for p in ("", "app.js", "logic.js", "app.css", "manifest.webmanifest", "icon-180.png", "art/bench-0.svg", "exercises.json"):
        assert (await cli.get("/gym/" + p)).status == 200, p
    assert "__" not in (await (await cli.get("/gym/sw.js")).text())
    assert (await cli.get("/gym/../server.py")).status == 404


async def test_ask_without_keys(cli, monkeypatch):
    monkeypatch.delenv("AI_PROVIDERS", raising=False); monkeypatch.delenv("OPENAI_API_KEYS", raising=False)
    await login(cli)
    assert "error" in await (await cli.post("/gym/api/ask", json={})).json()


def test_newer_wins():
    db = DB(":memory:")
    db.sync(0, [rec(updated=5, v="новий")])
    db.sync(0, [rec(updated=3, v="старий")])
    assert db.sync(0, [])["changes"][0]["data"]["v"] == "новий"
    db.sync(0, [rec(updated=6, deleted=True)])
    assert db.all("workout") == [] and db.sync(1, [])["changes"][0]["deleted"]


def test_bad_batch_changes_nothing():
    db = DB(":memory:")
    with pytest.raises(ValueError):
        db.sync(0, [rec(), {"kind": "evil"}])
    assert db.seq() == 0


def test_context_has_what_matters():
    db = DB(":memory:")
    db.sync(0, [rec("me", kind="profile", injuries="коліно", hidden=["squat"]),
                rec("w", start=1765000000000, items=[{"ex": "bench", "sets": [[60, 8, 0]], "feel": "Болить"}])])
    c = ai.context(db, LIB, "w")
    assert "коліно" in c and "60 кг × 8" in c and "Болить" in c and "bench | Жим" not in c  # уже зроблено
    assert "bench | Жим" in ai.context(db, LIB, None)
    assert "squat |" not in c and "Немає в залі: Присід" in c


@pytest.mark.parametrize("raw,ex", [('```json\n{"text":"ок","options":[{"exercise":"bench","reps":10},{"exercise":"bench"},{"exercise":["x"]},5]}\n```', ["bench"]),
                                    ('{"text":"ок","options":[{"exercise":"вигадка"}]}', []), ('{"text":"ок","options":null}', []), ("просто текст", [])])
def test_parse(raw, ex):
    r = ai.parse(raw, {"bench"})
    assert [o["exercise"] for o in r["options"]] == ex and r["text"]


async def test_cut_answer_goes_to_next(aiohttp_server, monkeypatch):
    from aiohttp import web
    seen = []

    async def chat(req):
        m = (await req.json())["model"]
        seen.append(m)
        if m == "busy":
            return web.Response(status=429)
        cut = m == "cut"
        return web.json_response({"choices": [{"finish_reason": "length" if cut else "stop", "message": {"content": '{"text": "обр' if cut else '{"text": "ок", "options": [{"exercise": "bench"}]}'}}]})
    a = web.Application()
    a.add_routes([web.post("/v1/chat/completions", chat)])
    url = str((await aiohttp_server(a)).make_url("/v1"))
    monkeypatch.setenv("OPENAI_API_KEYS", "[]")
    monkeypatch.setenv("AI_PROVIDERS", __import__("json").dumps([{"base_url": url, "key": "k", "model": m} for m in ("busy", "cut", "good")]))
    r = await ai.ask(DB(":memory:"), LIB, {"mode": "next"})
    assert seen == ["busy", "cut", "good"] and r["text"] == "ок" and r["options"][0]["exercise"] == "bench"
    seen.clear()
    await ai.ask(DB(":memory:"), LIB, {"mode": "next"})
    assert seen == ["cut", "good"]  # зайнятий відпочиває


def test_removed_machines_hide_exercises():
    lib = [{"id": "a", "need": [[1]]}, {"id": "b", "need": [[1], [2]]}, {"id": "c", "need": [[1, 2]]}, {"id": "d", "need": []}, {"id": "e"}]
    assert ai.hidden_ids({"gone": [1], "hidden": ["e"]}, lib) == {"a", "c", "e"}
    assert ai.hidden_ids({}, lib) == set()


async def test_pick_excludes_and_remembers(aiohttp_server, monkeypatch):
    from aiohttp import web
    got = []

    async def chat(req):
        got.append((await req.json())["messages"])
        return web.json_response({"choices": [{"message": {"content": '{"text": "ок", "options": [{"exercise": "bench"}, {"exercise": "squat", "why": "ноги"}]}'}}]})
    a = web.Application()
    a.add_routes([web.post("/v1/chat/completions", chat)])
    url = str((await aiohttp_server(a)).make_url("/v1"))
    monkeypatch.setenv("OPENAI_API_KEYS", "[]")
    monkeypatch.setenv("AI_PROVIDERS", __import__("json").dumps([{"base_url": url, "key": "k", "model": "m"}]))
    db = DB(":memory:")
    r = await ai.ask(db, LIB, {"mode": "pick", "list": ["bench", 7], "title": "Ноги", "question": "щось легке", "seen": "сміття"})
    assert [o["exercise"] for o in r["options"]] == ["squat"]
    assert "Жим" in got[0][-1]["content"] and "щось легке" in got[0][-1]["content"] and "bench |" not in got[0][0]["content"]
    r = await ai.ask(db, LIB, {"mode": "pick", "group": "Груди"})
    assert [o["exercise"] for o in r["options"]] == ["bench"]
    await ai.ask(db, LIB, {"mode": "chat", "question": "а ще?", "history": [{"me": 1, "text": "привіт"}, {"text": "вітаю"}, "сміття"]})
    assert [m["role"] for m in got[2]] == ["system", "user", "assistant", "user"]


def test_load_text():
    lib = {e["id"]: e for e in LIB}
    assert ai.load_text([{"items": [{"ex": "bench", "sets": [[1, 1]] * 3}, {"ex": "bench", "sets": [[1, 1]]}]}], lib) == "Груди 4 (м'язи: середина грудей 4, бічна голівка трицепса 2)"
    assert ai.load_text([], lib) == "нічого"


def test_lack_text():
    lib = {e["id"]: e for e in LIB}
    t = ai.lack_text([{"items": [{"ex": "bench", "sets": [[1, 1]] * 4}, {"ex": "зникла", "sets": [[1, 1]]}]}], lib)
    assert "середина грудей" not in t and "бічна голівка трицепса 2 з 5" in t and "верх грудей 0 з 4" in t
    t = ai.lack_text([], lib, {"Груди": 20, "Біцепс": 1})
    assert "верх грудей 0 з 8" in t and "плечовий м'яз 0 з 0.5" in t


def test_body_and_pain():
    assert ai.body_text([]) == "не записані"
    assert ai.body_text([{"id": "2026-12-08", "weight": 71.5}, {"id": "2026-12-01", "weight": 70, "arm": 33}]) == "вага 71.5 кг (2026-12-08, +1.5 від 2026-12-01), рука 33 см (2026-12-01)"
    db = DB(":memory:")
    now = int(time.time() * 1000)
    db.sync(0, [{"kind": "pain", "id": "p", "updated": 1, "data": {"t": now, "place": "Поперек", "side": "Справа", "level": 6, "numb": True, "ex": "squat", "note": "тягне"}},
                {"kind": "pain", "id": "q", "updated": 1, "data": {"t": now - 90 * 86400000, "place": "Коліно", "level": 3}},
                {"kind": "body", "id": "2026-12-08", "updated": 1, "data": {"weight": 70}}])
    c = ai.context(db, LIB, None)
    assert "Поперек Справа 6 з 10, німіє або віддає, під час: Присід; тягне" in c and "Коліно" not in c and "вага 70 кг" in c
