# SwachhaNet - AI Based Waste Management System

[![CI](https://github.com/vineetsaini10/swachhanet/actions/workflows/main.yml/badge.svg)](https://github.com/vineetsaini10/swachhanet/actions/workflows/main.yml)

Citizens report waste with a photo and their location. The app names the type of waste, tells them how to dispose of it, and sends the report to the right city ward. Ward staff see reports on a map, send the nearest free worker, and track each report until it is resolved.

Built by team **EcoIntellect** at the 36-hour Hackathon 4.0, SRMS CET Bareilly (April 2026), and improved since.

![Reporting waste, with disposal advice](docs/screenshots/report.png)

| Complaint management | Analytics |
| --- | --- |
| ![Complaint list with worker assignment](docs/screenshots/complaints.png) | ![Ward analytics](docs/screenshots/analytics.png) |

## What it does

**Citizens**
- Report waste with a photo (upload or camera) and GPS location
- See the waste category and how to dispose of it
- Follow each report from submitted to resolved, with notifications
- Learn through short modules and quizzes, and earn points, badges and streaks

**Ward staff**
- Dashboard with urgent reports, resolution rate and a 7-day trend
- Hotspot map that groups open reports within about 500 m of each other
- One-click assignment to the nearest available worker
- Live updates: new reports, assignments and status changes appear without a page refresh
- CSV export

## How it works

```mermaid
flowchart LR
  A[Next.js web app] -->|REST, JWT| B[Express API]
  B -->|Socket.IO events| A
  B --> C[(MongoDB)]
  B -->|photo job| D[Redis queue]
  D --> E[Python FastAPI service]
  B -->|hotspots| E
```

| Part | Built with |
| --- | --- |
| `frontend/` | Next.js, React, Tailwind CSS, React Query, Zustand, Leaflet, Chart.js |
| `backend/` | Node.js, Express, Mongoose, Redis, Bull, Socket.IO, JWT |
| `aiml/` | Python, FastAPI, PyTorch (MobileNetV2 image classifier), scikit-learn (DBSCAN clustering) |

Some design choices:
- **Wards from GPS.** Ward boundaries are stored as polygons, and a MongoDB `$geoIntersects` query finds the ward a report belongs to.
- **Photos are classified in the background.** Submitting a report does not wait for the model. A Redis queue retries if the Python service is down.
- **Roles are enforced on the server.** Sign-up always creates a citizen. Only an admin can create staff accounts, and staff can only read their own ward.
- **Refresh tokens rotate.** Each one works once, and is stored with an expiry index so MongoDB deletes it by itself.

## Run it

You need Node.js 20.19+, Python 3.10+, MongoDB 7 and Redis 7. Or use Docker for everything.

### With Docker

```bash
docker compose up --build
docker compose exec backend npm run seed
```

### Without Docker

```bash
# API, http://localhost:5000
cd backend
npm install
npm run setup     # creates .env with random secrets
npm run seed      # demo data. This wipes the database it points to.
npm run dev

# Python service, http://localhost:8000
cd aiml
python -m venv venv && source venv/bin/activate   # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --port 8000

# Web app, http://localhost:3000
cd frontend
npm install
npm run dev
```

On Windows, `run_all.bat` starts all three. Run `npm run seed` in `backend/` once for demo data.

Demo accounts after seeding:

| Role | Phone | Password |
| --- | --- | --- |
| Citizen | +919876543210 | citizen123 |
| Ward staff | +919876543211 | authority123 |

Set `NEXT_PUBLIC_DEMO_MODE=true` in the frontend to show one-click buttons for these on the login page.

## Tests

```bash
cd backend && npm test               # API tests, needs MongoDB running
cd aiml && python -m pytest tests    # Python service tests
cd backend && npm run smoke          # full flow against a running, seeded stack
```

GitHub Actions runs the API tests, the web build and the Python tests on every push.

## Known limits

- The classifier knows four groups: wet, dry, plastic and hazardous. Its training data puts glass and metal under "hazardous", so a clean steel can is labelled that way.
- By default the sign-up OTP is shown on screen in development or when `DEMO_MODE=true`. For real texts, set `OTP_PROVIDER` to `twilio` or `fast2sms` and add that provider's keys in `backend/.env`. These two have not been tested with a live account.
- The recycling center map needs a Google Places key (`GMAPS_API_KEY`). Without one it is empty, or shows labelled sample places when `NEXT_PUBLIC_DEMO_MODE=true`.
- Trend forecasts need at least 7 days of data.
- "Expected next" on a hotspot is a simple estimate from its trend, not a trained forecast.
