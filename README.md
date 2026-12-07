# The Decision Desk

**Research Smarter. Decide with Evidence.**

An agentic AI-powered investment research platform that combines multi-agent orchestration, financial data, RAG, evidence verification, and intelligent research scoring — built with the **Midnight Emerald** design system.

- **Frontend:** https://the-decision-desk.vercel.app
- **Backend:** https://the-decision-desk-backend.onrender.com
- **Repository:** https://github.com/bipulsinghaniya/The-Decision-Desk

## Project structure

- `frontend/` — Vite + React SPA (`/` landing, `/sample-report`, `/login`, `/signup`, `/verify-email`, `/forgot-password`, `/reset-password`, protected `/dashboard`)
- `backend/` — Express 5 + Mongoose authentication API (`/api/auth/*`, `/api/health`)

## Environment variables

Copy the placeholder templates to local `.env` files (never commit `.env`):

- `backend/.env.example` → `backend/.env`
  - `PORT` (default `5000`)
  - `NODE_ENV` (`development`)
  - `CLIENT_URL` (`http://localhost:5173`)
  - `MONGO_URI` (use a dedicated database such as `investment_research`)
  - `JWT_SECRET` (fresh random secret)
  - `JWT_EXPIRES_IN` (default `1d`)
  - `GOOGLE_CLIENT_ID`
  - `BREVO_API_KEY`
  - `SENDER_EMAIL`
  - `SENDER_NAME` (default `The Decision Desk`)
- `frontend/.env.example` → `frontend/.env`
  - `VITE_API_BASE_URL` (`http://localhost:5000/api`)
  - `VITE_GOOGLE_CLIENT_ID` (must match `GOOGLE_CLIENT_ID`)

## Google OAuth local configuration

This app uses Google Identity Services (`@react-oauth/google`) on the frontend to obtain an ID token and verifies it server-side with `google-auth-library`.

In Google Cloud Console → **APIs & Services → Credentials → OAuth 2.0 Client ID (Web application)**:

- **Authorized JavaScript origins**:
  - `http://localhost:5173`
- **Authorized redirect URIs** (if enabled by your client config):
  - `http://localhost:5173`

## Local development & testing

```powershell
# Backend
cd backend
npm install
npm test
npm run dev

# Frontend
cd frontend
npm install
npm run build
npm run dev
```
