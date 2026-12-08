# SiteDiary - Daily Site Documentation

Dark theme, no failure scanner. Flask + SQLite backend, vanilla JS installable PWA
with autosave drafts, an offline queue and built-in backup.

## Features
- Dashboard: reports today / this month, totals, recent delays and safety notes
- Daily report: project, contractor, date, weather, temperature, rainfall, work done,
  labour, plant, deliveries, delays, instructions, visitors, safety, next-day plan
- Photos: take photo or add many from gallery; each photo gets a label
  (Progress / Before / After / Defect / Safety issue / Delivery / Weather delay /
  Instruction / Other), a caption and a location tag; compressed to 1600 px on upload
- Daily safety checklist, GPS stamp, voice note, signature
- Register with search, per-report PDF (shows labels + captions), CSV export
- Autosave drafts, offline queue that syncs automatically, JSON backup / restore

## Run
```
python -m venv venv && venv\Scripts\activate     # Linux/Mac: source venv/bin/activate
pip install -r requirements.txt
python app.py        # http://localhost:5000
```
Docker: `docker build -t sitediary . && docker run -p 5000:5000 -v sitediary-data:/data sitediary`

## Config (env vars)
- `SITEDIARY_DATA` - folder for database and photos (default `./data`)
- `SITEDIARY_TOKEN` - optional; if set the API requires header `X-Token` (app asks once)

Camera, GPS and service worker need HTTPS (or localhost). On Render's free plan data is wiped on
restart; add a disk mounted at /data. Record-keeping aid only; statutory registers remain required.
