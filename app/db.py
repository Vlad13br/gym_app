"""Одна таблиця записів. Телефон тримає свою копію, сервер зводить зміни: новіший запис перемагає."""
import json
import sqlite3

KINDS = {"workout", "day", "custom", "profile", "body", "pain"}


class DB:
    def __init__(self, path: str):
        self.c = sqlite3.connect(path)
        self.c.row_factory = sqlite3.Row
        self.c.execute("PRAGMA journal_mode=WAL")
        self.c.execute("""CREATE TABLE IF NOT EXISTS records(
            kind TEXT, id TEXT, data TEXT, updated INTEGER, deleted INTEGER, seq INTEGER, PRIMARY KEY(kind, id))""")
        self.c.execute("CREATE INDEX IF NOT EXISTS records_seq ON records(seq)")

    def seq(self) -> int:
        return self.c.execute("SELECT COALESCE(MAX(seq), 0) FROM records").fetchone()[0]

    def sync(self, since: int, changes: list[dict]) -> dict:
        for ch in changes:
            if ch.get("kind") not in KINDS or not isinstance(ch.get("id"), str) or not isinstance(ch.get("updated"), int) \
                    or not isinstance(ch.get("data"), dict):
                raise ValueError("bad record")
        with self.c:
            n = self.seq()
            for ch in changes:
                old = self.c.execute("SELECT updated FROM records WHERE kind=? AND id=?", (ch["kind"], ch["id"])).fetchone()
                if old and old["updated"] >= ch["updated"]:
                    continue
                n += 1
                self.c.execute("INSERT OR REPLACE INTO records VALUES(?,?,?,?,?,?)",
                               (ch["kind"], ch["id"], json.dumps(ch["data"], ensure_ascii=False), ch["updated"],
                                int(bool(ch.get("deleted"))), n))
        rows = self.c.execute("SELECT * FROM records WHERE seq>? ORDER BY seq", (since,)).fetchall()
        return {"seq": self.seq(), "changes": [
            {"kind": r["kind"], "id": r["id"], "data": json.loads(r["data"]), "updated": r["updated"],
             "deleted": bool(r["deleted"])} for r in rows]}

    def all(self, kind: str) -> list[dict]:
        return [{**json.loads(r["data"]), "id": r["id"]} for r in
                self.c.execute("SELECT id, data FROM records WHERE kind=? AND deleted=0", (kind,))]
