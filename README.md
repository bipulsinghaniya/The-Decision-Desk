<p align="center">
  <img src="./frontend/src/assets/decision-desk-logo.svg" width="104" height="104" alt="The Decision Desk DD seal">
</p>

<h1 align="center">The Decision Desk</h1>

<p align="center"><strong>Research Smarter. Decide with Evidence.</strong></p>

<p align="center">
  An AI-powered investment research workspace that turns a company name into a cited report on its financials, market position, news, and risks.
</p>

<p align="center">
  <a href="https://the-decision-desk.vercel.app"><strong>Live demo</strong></a> ·
  <a href="#explore-the-app"><strong>Explore the app</strong></a> ·
  <a href="#run-locally"><strong>Run locally</strong></a> ·
  <a href="#api-reference"><strong>API reference</strong></a>
</p>

<p align="center">
  <img alt="React" src="https://img.shields.io/badge/React-61DAFB?style=flat-square&amp;logo=react&amp;logoColor=111827">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-339933?style=flat-square&amp;logo=nodedotjs&amp;logoColor=white">
  <img alt="LangGraph" src="https://img.shields.io/badge/LangGraph-145544?style=flat-square">
  <img alt="Gemini" src="https://img.shields.io/badge/Gemini-6554D9?style=flat-square">
  <img alt="Pinecone" src="https://img.shields.io/badge/Pinecone-111827?style=flat-square">
</p>

---

## Explore the app

1. **Preview a report.** Open the [live demo](https://the-decision-desk.vercel.app) and select **View Sample Report** to preview the layout before signing in.
2. **Research a company.** Sign in, enter a name such as Infosys or NVIDIA, and follow live progress as the app resolves the company, finds sources, and checks the results.
3. **Inspect the evidence.** Open citations in the report to see the supporting evidence. Review the score breakdown, revisit saved reports from History, or print a report to PDF.

| What you see | How to read it |
| --- | --- |
| **Business research score** | A weighted assessment across financial health, market position, growth potential, recent developments, and risk resilience. |
| **Evidence coverage** | The share of scorecard weight supported well enough to score. At 50–99% coverage, a displayed score is provisional. |
| **Valuation assessment** | A separate comparison that uses suitable peer multiples when market data is available. |
| **Investment verdict** | The committee's conclusion when the evidence and valuation meet its eligibility checks. If the verdict is withheld, the report can still show supported findings and explain what's missing. |

## How the research pipeline works

The API accepts a company name and starts a background job. Company and ticker discovery identify the issuer and its official domain before the research graph runs. The browser receives progress over Server-Sent Events (SSE) and can fall back to polling for job status.

```mermaid
flowchart TD
    P["Prepare annual-report evidence"] --> F["Financial research"] & M["Market research"] & N["News research"] & R["Risk research"]
    F & M & N & R --> C["Collect findings"]
    C --> V["Verify claims"]
    V --> D{"Retry eligible?"}
    D -->|Yes| T["Retry selected agents"]
    T --> E["Verify retried results"]
    E --> D
    D -->|No| I["Committee synthesis"]
    I --> S["Finalize and save report"]
```

- **Evidence collection.** Tavily finds web sources and annual-report PDFs. The RAG pipeline extracts report text, indexes selected chunks in Pinecone, and retrieves passages relevant to each research question. Yahoo Finance supplies available financial and market data.
- **Analysis and verification.** LangGraph runs four research agents in parallel. LangChain calls Gemini for structured findings and claim checks. The verifier looks for source IDs, supporting quotes, and issues such as mismatched dates or periods.
- **Targeted recovery.** Agents have up to two attempts, including the initial run. Retries and reverification focus on unresolved agents. A shared Bottleneck limiter paces Gemini generation calls within the backend process.
- **Synthesis.** The committee uses supported claims and, where available, peer valuation evidence. MongoDB stores the report and its research history.

## Stack and source map

| Layer | Technology | Start here |
| --- | --- | --- |
| Web | React, Vite, React Router, Midnight Emerald CSS | [frontend/src](./frontend/src/) |
| API and data | Node.js, Express, Mongoose, MongoDB, Redis | [backend/app.cjs](./backend/app.cjs) · [controllers](./backend/controllers/) |
| Agent orchestration | LangGraph, LangChain, Gemini, Zod | [workflow.js](./backend/graph/workflow.js) · [agents](./backend/agents/) |
| Research and retrieval | Tavily, Yahoo Finance, PDF parsing, Gemini embeddings, Pinecone | [RAG](./backend/rag/) · [services](./backend/services/) |
| Authentication | JWT, Google Identity Services, email OTP via SMTP | [auth routes](./backend/routes/authRoutes.cjs) |
| Hosting | Vercel frontend, Render backend | [Frontend](https://the-decision-desk.vercel.app) · [API health](https://the-decision-desk-backend.onrender.com/api/health) |

## Run locally

Use **Node.js 22.12+** with npm. Configure MongoDB and Redis for the backend. Live research additionally needs Gemini, Tavily, and a compatible Pinecone index.

```bash
git clone https://github.com/bipulsinghaniya/The-Decision-Desk.git
cd The-Decision-Desk
```

From the repository root, run the following in **two separate terminals**. Fill in each copied environment file before starting its server.

**Backend**

```powershell
cd backend
Copy-Item .env.example .env
npm ci
npm run dev
```

**Frontend**

```powershell
cd frontend
Copy-Item .env.example .env
npm ci
npm run dev
```

On macOS or Linux, use `cp .env.example .env` in each folder. Open [localhost:5173](http://localhost:5173). The API health check is at [localhost:5000/api/health](http://localhost:5000/api/health).

### Environment variables

Use the checked-in templates for the full configuration. Keep populated `.env` files out of Git.

| Area | Keys and setup |
| --- | --- |
| Server | `PORT=5000`, `NODE_ENV=development`, `CLIENT_URL=http://localhost:5173` |
| Storage | `MONGO_URI`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASS`, optional Redis key prefix via `REDIS_PREFIX` |
| Sessions | `JWT_SECRET` with a fresh random secret, `JWT_EXPIRES_IN=1d` |
| Google sign-in | `GOOGLE_CLIENT_ID` on the backend and the same ID in `VITE_GOOGLE_CLIENT_ID` on the frontend |
| Email OTP | `EMAIL_TRANSPORT=brevo` with `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, or `EMAIL_TRANSPORT=mailtrap` with the corresponding `MAILTRAP_*` variables. Set `SENDER_EMAIL` and `SENDER_NAME`. |
| Research | `GOOGLE_API_KEY`, `GEMINI_MODEL`, `TAVILY_API_KEY` |
| Vector search | `PINECONE_API_KEY`, `PINECONE_INDEX_NAME`, `PINECONE_NAMESPACE`, optional `PINECONE_HOST`. The default index configuration uses 1024 dimensions and cosine similarity. Match `RAG_EMBEDDING_DIMENSIONS` to your index and keep `GEMINI_EMBEDDING_MODEL` consistent with existing vectors. |
| Browser API | `VITE_API_BASE_URL=http://localhost:5000/api` |

[Backend template](./backend/.env.example) · [Frontend template](./frontend/.env.example)

<details>
<summary><strong>Google OAuth setup</strong></summary>

Create an OAuth **Web application** client under Google Cloud Console → APIs & Services → Credentials. Add `http://localhost:5173` under **Authorized JavaScript origins**. Add your deployed frontend origin for hosted sign-in. If your OAuth flow uses redirect mode, configure its exact callback under **Authorized redirect URIs**.

The React client obtains an ID token with Google Identity Services. The backend checks it against the configured client ID using `google-auth-library`.

</details>

### Tests and build

| Directory | Command | Purpose |
| --- | --- | --- |
| `frontend/` | `npm test` | Frontend regression tests |
| `frontend/` | `npm run build` | Production bundle |
| `backend/` | `npm test` | Backend suite, including provider-backed tests that need credentials and network access |
| `backend/` | `node --test tests/businessScorecard.test.js tests/committee.test.js tests/rateLimiter.test.js` | Focused checks for scoring, synthesis, and throttling |

## API reference

Research endpoints use `Authorization: Bearer <token>`. Reports and history are scoped to the signed-in user.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check server availability |
| POST | `/api/research` | Start a job with `{"company":"Infosys"}` and receive HTTP `202` |
| GET | `/api/research?page=1&limit=10` | List saved research with pagination |
| GET | `/api/research/:id/events` | Stream live research progress |
| GET | `/api/research/:id` | Fetch job status or the saved report |
| DELETE | `/api/research/:id` | Delete a finished or failed report |

Registration, email verification, sign-in, password reset, and session endpoints are defined in the [authentication router](./backend/routes/authRoutes.cjs) under `/api/auth`.

## Research limits

- Live runs depend on provider availability, API quotas, and source coverage. A run can finish with a partial report when data is missing or an external service fails.
- The default API workflow samples annual-report chunks. Its citations reflect the retrieved evidence, and the verification process checks support within that evidence.
- Background execution and request pacing run within a single backend process. Interrupted jobs are marked failed on server startup.

> Built as a portfolio and educational research project. Reports are for informational use and do not constitute investment advice.

---

<p align="center">
  Built by <strong>Bipul Singhaniya</strong> ·
  <a href="https://github.com/bipulsinghaniya">GitHub</a>
</p>
