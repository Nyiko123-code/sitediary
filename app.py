import os, io, json, csv, base64, sqlite3, uuid
from datetime import date
from flask import Flask, request, jsonify, send_from_directory, send_file, abort, g
from PIL import Image, ImageOps
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle, Image as RLImage

BASE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("SITEDIARY_DATA", os.path.join(BASE, "data"))
PHOTOS = os.path.join(DATA, "photos")
TOKEN = os.environ.get("SITEDIARY_TOKEN", "")
os.makedirs(PHOTOS, exist_ok=True)
app = Flask(__name__, static_folder="static", static_url_path="/static")
app.config["MAX_CONTENT_LENGTH"] = 200 * 1024 * 1024
FIELDS = ["project", "contractor", "report_date", "author", "weather", "temperature", "rainfall_mm", "work_done",
          "labour", "equipment", "deliveries", "delays", "instructions", "visitors", "safety", "next_day",
          "gps", "checklist", "signature"]
AEXT = {"audio/webm": "webm", "video/webm": "webm", "audio/ogg": "ogg", "audio/mp4": "m4a", "audio/x-m4a": "m4a",
        "audio/mpeg": "mp3", "audio/wav": "wav"}

def db():
    if "db" not in g:
        g.db = sqlite3.connect(os.path.join(DATA, "sitediary.db"))
        g.db.row_factory = sqlite3.Row
    return g.db

@app.teardown_appcontext
def close(_):
    d = g.pop("db", None)
    if d: d.close()

def init():
    c = sqlite3.connect(os.path.join(DATA, "sitediary.db"))
    c.executescript("""CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT,
      project TEXT, report_date TEXT, author TEXT, weather TEXT, temperature TEXT, rainfall_mm TEXT,
      work_done TEXT, labour TEXT, equipment TEXT, deliveries TEXT, delays TEXT, instructions TEXT,
      visitors TEXT, safety TEXT, next_day TEXT, gps TEXT, checklist TEXT, signature TEXT,
      created TEXT DEFAULT CURRENT_TIMESTAMP);
      CREATE TABLE IF NOT EXISTS photos(id INTEGER PRIMARY KEY AUTOINCREMENT, report_id INTEGER,
      filename TEXT, caption TEXT, location TEXT, label TEXT, taken TEXT DEFAULT CURRENT_TIMESTAMP);""")
    for table, col in (("reports", "contractor"), ("photos", "label"), ("reports", "audio")):
        try: c.execute(f"ALTER TABLE {table} ADD COLUMN {col} TEXT")
        except sqlite3.OperationalError: pass
    c.commit(); c.close()
init()

@app.before_request
def auth():
    if TOKEN and request.path.startswith(("/api/", "/photos/")):
        if request.headers.get("X-Token", request.args.get("token", "")) != TOKEN:
            abort(401)

def save_photo(f):
    try:
        im = ImageOps.exif_transpose(Image.open(f.stream)).convert("RGB")
    except Exception:
        return None
    im.thumbnail((1920, 1920))
    name = uuid.uuid4().hex + ".jpg"
    im.save(os.path.join(PHOTOS, name), "JPEG", quality=82, optimize=True)
    return name

def add_photos(rid):
    n = 0
    for name, stream in request.files.items():
        if not name.startswith("photos"): continue
        idx = name.split(":", 1)[1] if ":" in name else "0"
        fn = save_photo(stream)
        if not fn: continue
        db().execute("INSERT INTO photos(report_id,filename,caption,location,label) VALUES(?,?,?,?,?)",
                     (rid, fn, request.form.get(f"cap:{idx}", ""), request.form.get(f"loc:{idx}", ""),
                      request.form.get(f"lab:{idx}", "")))
        n += 1
    db().commit()
    return n

def audio_list(r):
    try: return json.loads(r["audio"] or "[]")
    except (ValueError, TypeError, KeyError, IndexError): return []

def add_audio(rid):
    row = db().execute("SELECT audio FROM reports WHERE id=?", (rid,)).fetchone()
    cur, n = (audio_list(row) if row else []), 0
    for name, f in request.files.items():
        if not name.startswith("audio"): continue
        ext = AEXT.get((f.mimetype or "").split(";")[0].strip().lower(), "webm")
        fn = "audio_" + uuid.uuid4().hex + "." + ext
        f.save(os.path.join(PHOTOS, fn)); cur.append(fn); n += 1
    if n:
        db().execute("UPDATE reports SET audio=? WHERE id=?", (json.dumps(cur), rid)); db().commit()
    return n

def report_dict(r, full=True):
    d = dict(r)
    d["audio"] = audio_list(r)
    ph = db().execute("SELECT * FROM photos WHERE report_id=? ORDER BY id", (r["id"],)).fetchall()
    d["photo_count"] = len(ph)
    if full: d["photos"] = [dict(p) for p in ph]
    else:
        d.pop("signature", None)
        d["thumb"] = ph[0]["filename"] if ph else None
    return d

def form_values():
    return {k: (request.form.get(k, "") if k == "signature" else request.form.get(k, "").strip()) for k in FIELDS}

@app.route("/")
def index(): return send_from_directory("static", "index.html")

@app.route("/api/stats")
def stats():
    d, today = db(), date.today()
    one = lambda q, a=(): d.execute(q, a).fetchone()[0]
    rows = lambda col: [dict(x) for x in d.execute(
        f"SELECT id,project,report_date,{col} AS note FROM reports WHERE TRIM(COALESCE({col},''))!='' ORDER BY report_date DESC, id DESC LIMIT 5")]
    return jsonify(total=one("SELECT COUNT(*) FROM reports"), photos=one("SELECT COUNT(*) FROM photos"),
                   today=one("SELECT COUNT(*) FROM reports WHERE report_date=?", (today.isoformat(),)),
                   month=one("SELECT COUNT(*) FROM reports WHERE report_date>=?", (today.replace(day=1).isoformat(),)),
                   delays=rows("delays"), safety=rows("safety"))

@app.route("/api/export.csv")
def export_csv():
    cols = [k for k in FIELDS if k != "signature"]
    out = io.StringIO(); w = csv.writer(out); w.writerow(["id"] + cols + ["photos"])
    for r in db().execute("SELECT * FROM reports ORDER BY report_date DESC, id DESC").fetchall():
        n = db().execute("SELECT COUNT(*) FROM photos WHERE report_id=?", (r["id"],)).fetchone()[0]
        w.writerow([r["id"]] + [r[k] for k in cols] + [n])
    return send_file(io.BytesIO(out.getvalue().encode("utf-8-sig")), mimetype="text/csv", download_name="site-reports.csv")

@app.route("/api/reports", methods=["GET"])
def list_reports():
    q = request.args.get("q", "").strip()
    sql, a = "SELECT * FROM reports", []
    if q:
        sql += " WHERE project LIKE ? OR contractor LIKE ? OR work_done LIKE ? OR report_date LIKE ? OR author LIKE ?"; a = [f"%{q}%"] * 5
    return jsonify([report_dict(r, False) for r in db().execute(sql + " ORDER BY report_date DESC, id DESC", a)])

@app.route("/api/reports", methods=["POST"])
def create_report():
    v = form_values()
    if not v["report_date"]: v["report_date"] = date.today().isoformat()
    if not v["project"]: return jsonify(error="Project name is required"), 400
    cur = db().execute(f"INSERT INTO reports({','.join(FIELDS)}) VALUES({','.join('?'*len(FIELDS))})", [v[k] for k in FIELDS])
    db().commit()
    return jsonify(id=cur.lastrowid, photos=add_photos(cur.lastrowid), audio=add_audio(cur.lastrowid)), 201

@app.route("/api/reports/<int:rid>", methods=["GET"])
def get_report(rid):
    r = db().execute("SELECT * FROM reports WHERE id=?", (rid,)).fetchone()
    if not r: abort(404)
    return jsonify(report_dict(r))

@app.route("/api/reports/<int:rid>", methods=["PUT"])
def update_report(rid):
    if not db().execute("SELECT 1 FROM reports WHERE id=?", (rid,)).fetchone(): abort(404)
    v = form_values()
    db().execute(f"UPDATE reports SET {','.join(k+'=?' for k in FIELDS)} WHERE id=?", [v[k] for k in FIELDS] + [rid])
    db().commit()
    return jsonify(ok=True, photos=add_photos(rid), audio=add_audio(rid))

@app.route("/api/reports/<int:rid>/audio/<name>", methods=["DELETE"])
def delete_audio(rid, name):
    r = db().execute("SELECT audio FROM reports WHERE id=?", (rid,)).fetchone()
    if not r: abort(404)
    cur, name = audio_list(r), os.path.basename(name)
    if name not in cur: abort(404)
    cur.remove(name)
    try: os.remove(os.path.join(PHOTOS, name))
    except OSError: pass
    db().execute("UPDATE reports SET audio=? WHERE id=?", (json.dumps(cur), rid)); db().commit()
    return jsonify(ok=True)

@app.route("/api/photos/<int:pid>", methods=["PATCH", "DELETE"])
def photo_edit(pid):
    p = db().execute("SELECT * FROM photos WHERE id=?", (pid,)).fetchone()
    if not p: abort(404)
    if request.method == "PATCH":
        b = request.get_json(silent=True) or {}
        db().execute("UPDATE photos SET caption=?, label=? WHERE id=?",
                     (b.get("caption", p["caption"]), b.get("label", p["label"]), pid))
    else:
        try: os.remove(os.path.join(PHOTOS, p["filename"]))
        except OSError: pass
        db().execute("DELETE FROM photos WHERE id=?", (pid,))
    db().commit()
    return jsonify(ok=True)

@app.route("/api/reports/<int:rid>", methods=["DELETE"])
def delete_report(rid):
    for p in db().execute("SELECT filename FROM photos WHERE report_id=?", (rid,)).fetchall():
        try: os.remove(os.path.join(PHOTOS, p["filename"]))
        except OSError: pass
    r = db().execute("SELECT audio FROM reports WHERE id=?", (rid,)).fetchone()
    for a in (audio_list(r) if r else []):
        try: os.remove(os.path.join(PHOTOS, os.path.basename(a)))
        except OSError: pass
    db().execute("DELETE FROM photos WHERE report_id=?", (rid,))
    db().execute("DELETE FROM reports WHERE id=?", (rid,))
    db().commit()
    return jsonify(ok=True)

@app.route("/photos/<name>")
def photo(name): return send_from_directory(PHOTOS, os.path.basename(name))

@app.route("/api/reports/<int:rid>/pdf")
def pdf(rid):
    r = db().execute("SELECT * FROM reports WHERE id=?", (rid,)).fetchone()
    if not r: abort(404)
    photos = db().execute("SELECT * FROM photos WHERE report_id=? ORDER BY id", (rid,)).fetchall()
    ss = getSampleStyleSheet(); sm = ss["BodyText"]; sm.fontSize = 9
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=15*mm, rightMargin=15*mm, topMargin=15*mm, bottomMargin=15*mm,
                            title=f"Daily Site Report {r['report_date']}")
    esc = lambda s: (s or "-").replace("&", "&amp;").replace("<", "&lt;").replace("\n", "<br/>")
    el = [Paragraph("Daily Site Report", ss["Title"]),
          Paragraph(f"<b>{esc(r['project'])}</b> &nbsp;|&nbsp; {esc(r['report_date'])} &nbsp;|&nbsp; Report no. {r['id']}", ss["Heading3"]), Spacer(1, 4)]
    rows = [("Project", r["project"]), ("Contractor", r["contractor"]), ("Prepared by", r["author"]),
            ("Weather", f"{r['weather'] or '-'}  {r['temperature'] or ''}"), ("Rainfall (mm)", r["rainfall_mm"]),
            ("Work done", r["work_done"]), ("Labour on site", r["labour"]), ("Plant / equipment", r["equipment"]),
            ("Deliveries", r["deliveries"]), ("Delays / obstructions", r["delays"]),
            ("Instructions received", r["instructions"]), ("Visitors", r["visitors"]),
            ("Safety / incidents", r["safety"]), ("Planned for next day", r["next_day"]), ("GPS", r["gps"])]
    t = Table([[Paragraph(f"<b>{a}</b>", sm), Paragraph(esc(b), sm)] for a, b in rows], colWidths=[45*mm, 135*mm])
    t.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), .4, colors.grey), ("VALIGN", (0, 0), (-1, -1), "TOP"),
                           ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#e8eef5"))]))
    el += [t, Spacer(1, 8)]
    try: chk = json.loads(r["checklist"] or "[]")
    except ValueError: chk = []
    if chk:
        el.append(Paragraph("Daily safety checklist", ss["Heading2"]))
        ct = Table([[Paragraph(esc(c.get("item", "")), sm), Paragraph("Yes" if c.get("ok") else "No", sm)] for c in chk], colWidths=[160*mm, 20*mm])
        ct.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), .4, colors.grey)])); el += [ct, Spacer(1, 8)]
    if photos:
        el.append(Paragraph(f"Photographs ({len(photos)})", ss["Heading2"]))
        cells = []
        for i, p in enumerate(photos, 1):
            path = os.path.join(PHOTOS, p["filename"])
            if not os.path.exists(path): continue
            w, h = Image.open(path).size
            s = min(85*mm / w, 65*mm / h)
            tag = f"[{p['label']}] " if p["label"] else ""
            loc = f" ({p['location']})" if p["location"] else ""
            cap = esc(f"{i}. {tag}{p['caption'] or ''}{loc}".strip())
            cells.append([RLImage(path, w*s, h*s), Paragraph(cap, sm)])
        grid = []
        for i in range(0, len(cells), 2):
            pair = cells[i:i+2]
            grid.append(list(pair) + [""] * (2 - len(pair)))
        if grid:
            pt = Table(grid, colWidths=[90*mm, 90*mm]); pt.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "TOP")]))
            el.append(pt)
    el.append(Spacer(1, 14))
    sig = r["signature"] or ""
    if sig.startswith("data:image/png;base64,"):
        try: el.append(RLImage(io.BytesIO(base64.b64decode(sig.split(",", 1)[1])), 50*mm, 17*mm))
        except Exception: pass
    el.append(Paragraph(f"Signed by: {esc(r['author'])} &nbsp;&nbsp; Date: {esc(r['report_date'])}", sm))
    doc.build(el); buf.seek(0)
    return send_file(buf, mimetype="application/pdf", download_name=f"site-report-{r['report_date']}-{r['id']}.pdf")

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)))
