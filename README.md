# InternTrack

InternTrack is a local internship tracker and alumni networking workspace for engineering students. Applications often span job portals, inboxes, spreadsheets, and personal notes. When those records drift apart, it is easy to miss an assessment deadline or forget to follow up with someone who offered to help. InternTrack brings those decisions into one workspace and explains which opportunities are worth attention next.

## Implemented features

| Area | What you can do |
| --- | --- |
| Overview | See application counts, response rate, weekly activity, status distribution, recent changes, and upcoming deadlines and follow-ups. |
| Applications | Create, edit, search, sort, filter, and delete internship applications. Record deadlines, sources, links, notes, and personal importance. |
| Kanban | Move applications between Wishlist, Applied, Assessment, Interview, Offer, and Rejected by dragging cards or using a stage selector. Changes persist in SQLite. |
| Alumni network | Maintain contact records, relationship and referral status, and outreach dates. |
| Referrals | Match active applications and alumni by normalized company name. Edit and copy a referral or follow-up message generated from a local template. |
| Follow-ups | See overdue, due-today, and upcoming outreach. Reschedule pending outreach or mark it complete and review the completion history. |
| Priorities | Rank active internships, inspect each factor's contribution, set an importance rating per application, and configure workspace-wide weights. |
| Analytics and export | Review stage progression, conversion rates, weekly submissions, and sources. Download application fields as CSV. |
| Demo workspace | Load fictional records with relative dates or clear the demo entries while retaining personal records. |

The app runs on loopback and uses a local SQLite file. It has no accounts or external AI dependencies.

## Technology stack

| Area | Technology |
| --- | --- |
| Frontend | React 19, JavaScript, Vite 8, custom CSS |
| Charts and icons | Recharts 3 and Lucide React |
| API | Node.js and Express 4 |
| Storage | SQLite via the built-in `node:sqlite` module, with write-ahead logging and foreign keys enabled |
| Tests | Node.js test runner, HTTP integration tests, and temporary SQLite databases |

## System architecture

```mermaid
flowchart LR
    Browser["Browser · React workspace"]
    Engine["Shared JavaScript · priority scoring, dates, analytics"]
    Vite["Vite · frontend and development API proxy"]
    Express["Express · REST API and production frontend"]
    Storage[("Local SQLite database")]
    Browser -->|"Uses workspace data"| Engine
    Browser -->|"HTTP in development · 5173"| Vite
    Vite -->|"/api proxy"| Express
    Browser -->|"HTTP in production mode · 3001"| Express
    Express -->|"Validation and parameterized SQL"| Storage
```

`frontend/src/` contains the workspace UI. `backend/` contains the API, validation, database setup, and demo seed. `shared/` contains rules used by the client and server, including the priority factor definitions. The client computes recommendations from the workspace API response. SQLite stores records, settings, and activity rather than a snapshot of a score that changes with the date.

## Install and run

Install **Node.js 22.13 or newer** and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open [InternTrack on port 5173](http://127.0.0.1:5173). Vite starts the frontend and proxies requests to Express on port 3001. Press Ctrl+C to stop both processes. The workspace starts empty. Choose **Load demo data** to explore it with fictional examples. Press **Cmd+K** or **Ctrl+K** to search applications and contacts.

To run the production build locally, stop the dev server first:

```sh
npm run build
npm start
```

Open [InternTrack on port 3001](http://127.0.0.1:3001). Express serves both the API and the build in `frontend/dist/`.

| Setting | Default | Purpose |
| --- | --- | --- |
| `INTERNTRACK_PORT` | `3001` | Express port. The dev proxy uses the same setting. Vite's browser port remains 5173. |
| `INTERNTRACK_DB` | `backend/data/interntrack.sqlite` | Database path. Use an absolute path for a custom location, or `:memory:` for a disposable session. |

For example, run `INTERNTRACK_PORT=3087 npm run dev` in a POSIX shell when port 3001 is occupied. The app creates the database directory and schema automatically. For a local backup, stop the app and copy the database directory, including any SQLite sidecar files. Custom databases with extensionless filenames should live outside the checkout or under the ignored `backend/data/` directory.

## Database schema

| Table | Columns and relationships |
| --- | --- |
| `applications` | Integer primary key `id`. Text columns `company`, `role`, `location`, `stipend`, `applicationDate`, `deadline`, `jobUrl`, `source`, `status`, `notes`, `createdAt`, and `lastActivityAt`. Integer columns `importance` (1–5, default 3), `completed`, `assessmentReached`, `interviewReached`, `offerReached`, `responseReached`, and `demo`. |
| `contacts` | Integer primary key `id`. Text columns `name`, `company`, `designation`, `university`, `graduationYear`, `linkedinUrl`, `email`, `relationship`, `referralStatus`, `lastContacted`, `nextFollowUp`, `notes`, and `createdAt`. Integer demo flag `demo`. |
| `followup_history` | Integer primary key `id`, integer `contactId` referencing `contacts.id` with cascade delete, and text columns `dueDate` and `completedDate`. A contact may have many completed follow-ups and one pending date on the contact record. |
| `activity` | Integer primary key `id`, text columns `entity`, `message`, and `createdAt`, and integer demo flag `demo`. Stores application and contact events. |
| `priority_settings` | Text primary key `factor` and integer `weight` (0–100). Defaults are used before settings are saved. |

Calendar dates use `YYYY-MM-DD`. Empty optional text fields use an empty string. Timestamps use UTC `YYYY-MM-DD HH:MM:SS`. SQLite flags use integers `0` and `1`. Schema upgrades add missing priority columns to existing workspaces. Application-to-contact matches use the normalized company name and do not require a foreign key.

## REST API

Use the `/api` prefix on the app URL. Send `Content-Type: application/json` for writes, including an empty JSON object for DELETE and demo operations. Requests and responses use JSON except for CSV downloads and explicitly empty responses.

| Method | Path | Success | Behavior |
| --- | --- | --- | --- |
| GET | `/api/workspace` | 200 | Returns `applications`, `contacts`, `completedFollowups`, `activity` (latest 20), `priorityWeights`, and `hasDemo`. |
| GET | `/api/applications` | 200 | Lists applications newest ID first. |
| POST | `/api/applications` | 201 | Creates an application and returns its record. |
| GET | `/api/applications/:id` | 200 | Returns a single application by numeric ID. |
| PATCH | `/api/applications/:id` | 200 | Updates supplied fields and returns the record. A status-only update moves a Kanban card. |
| DELETE | `/api/applications/:id` | 204 | Deletes an application. |
| GET | `/api/applications/export` | 200 | Downloads `interntrack-applications.csv` for all applications. |
| GET | `/api/contacts` | 200 | Lists contacts newest ID first. |
| POST | `/api/contacts` | 201 | Creates a contact and returns its record. |
| GET | `/api/contacts/:id` | 200 | Returns a single contact by numeric ID. |
| PATCH | `/api/contacts/:id` | 200 | Updates supplied fields and returns the record. Set `nextFollowUp` to schedule or reschedule outreach. |
| DELETE | `/api/contacts/:id` | 204 | Deletes a contact and that contact's completed follow-up history. |
| POST | `/api/contacts/:id/followups/complete` | 204 | Requires the current `dueDate`. Optional `completedDate` defaults to today's date on the server. Records completion, clears the pending date, and advances `lastContacted` if appropriate. |
| GET | `/api/priority-weights` | 200 | Returns the current object of six weights. |
| PUT | `/api/priority-weights` | 200 | Replaces and returns all six weights. Each must be an integer from 0 to 100, with at least one positive weight. |
| POST | `/api/demo` | 201, empty body | Loads fictional applications, alumni, and activity. Returns 409 if demo applications or contacts already exist. |
| DELETE | `/api/demo` | 204 | Clears demo applications, contacts, related follow-up history, and demo activity. |

**Application request fields** include required `company` and `role` on creation, plus `location`, `stipend`, `applicationDate`, `deadline`, `jobUrl`, `source`, `status`, `notes`, `importance`, and `completed`. Status defaults to `Wishlist`. Send importance as an integer and completion as a JSON boolean. The returned completion flag is a SQLite integer.

**Contact request fields** include required `name` and `company` on creation, plus `designation`, `university`, `graduationYear`, `linkedinUrl`, `email`, `relationship`, `referralStatus`, `lastContacted`, `nextFollowUp`, and `notes`. Relationship values are `New`, `Reached out`, `Connected`, and `In touch`. Referral states are `Not requested`, `Requested`, `Referred`, and `Declined`. Creation defaults to `New` and `Not requested`.

**Errors** use the shape `{"error":"Message"}`. The API returns 400 for invalid input, 403 for disallowed write origins, 404 for unknown records or routes, 409 for a stale follow-up date or an already-loaded demo, 413 for bodies above 64 KiB, and 415 for unsupported content types or encodings.

Example against the dev server using fictional data:

```sh
curl -X POST http://127.0.0.1:5173/api/applications \
  -H 'Content-Type: application/json' \
  -d '{"company":"Orbit Labs","role":"Platform Engineering Intern","status":"Wishlist","importance":4}'
```

## Opportunity Priority Engine

Open **Priorities** for the ranked list and expand an application to see its factor values and points. **Configure weights** saves workspace-wide settings in SQLite. Set application importance from 1 to 5 in the application editor. New and existing applications default to 3.

Wishlist, Applied, Assessment, and Interview entries qualify unless marked completed. Offers, rejections, and manually completed applications remain in the workspace and are excluded from active recommendations.

```text
maximum points = 100 × factor weight ÷ sum of all weights
factor points  = maximum points × factor strength
priority score = round(sum of factor points)
```

| Factor and API key | Default weight | Strength from 0 to 1 |
| --- | ---: | --- |
| Deadline urgency · `deadline` | 30 | 1 when due today or overdue, decreasing linearly to 0 at 14 days away. Missing deadlines contribute 0. |
| Referral availability · `referral` | 15 | 1 if at least one contact at the same company has referral status Not requested or Requested. Otherwise 0. |
| Pending follow-ups · `followup` | 15 | Uses the earliest scheduled contact follow-up for the company. Due or overdue scores 1, within seven days scores 0.75, beyond seven days scores 0.25. No pending date scores 0. |
| Application stage · `stage` | 15 | Wishlist 0.35, Applied 0.45, Assessment 0.80, Interview 1. |
| Inactivity · `inactivity` | 10 | Increases linearly from 0 today to 1 after 14 calendar days. Uses the latest recorded substantive edit or stage change, with the application or creation date as a fallback. Changes to importance or completion alone leave this clock unchanged. |
| Personal importance · `importance` | 15 | Ratings 1 through 5 correspond to 0, 0.25, 0.50, 0.75, and 1. |

A weight of 0 disables that factor. For tied scores, the earlier deadline comes first, followed by company name and record ID. The dashboard shows the top three ranked applications, up to three matched contacts with follow-ups due within seven days or overdue, and up to three deadlines from today through the next seven days. Historical edits made before the priority upgrade are unavailable to the inactivity calculation.

### Analytics definitions

Submitted applications are entries beyond Wishlist, entries with an application date, or entries that have recorded a response milestone. The response rate uses submitted applications as its denominator and counts assessment, interview, offer, or rejection as a response. Interview and offer conversion also use submitted applications as the denominator and retain reached milestones after a later stage change. Weekly trends use recorded application dates and Monday-starting weeks.

## Testing

```sh
npm ci
npm test
npm run build
```

The Node.js test suite covers application and contact operations, API validation, temporary SQLite restart and migration, demo isolation, CSV export, referral matching, local calendar boundaries, analytics, score calculations, ranking, and persisted weights. Integration tests bind to temporary loopback ports and use disposable database files.

For a browser smoke check, load the fictional demo workspace, drag a Kanban card, expand a priority score, change a weight and reload, then complete a contact follow-up and check its history.

## Future improvements

- Calendar export and optional local reminders for deadlines and outreach.
- Company aliases and per-application referral history.
- CSV import with validation and duplicate detection.
- Automated browser tests for the core UI workflows.

## License

InternTrack is available under the [MIT License](LICENSE).
