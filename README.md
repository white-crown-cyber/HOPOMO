# HOPOMO

A modular starter workspace for the HOPOMO social application.

## Requirements
- Node.js 20 or newer
- npm

## Project layout
- `frontend/` — React + TypeScript + Vite application
- `backend/` — Node.js + Express + TypeScript API
- `docs/` — architecture and development notes

## Run the frontend
```bash
cd frontend
npm install
npm run dev
```

## Run the backend
Open another terminal:
```bash
cd backend
npm install
npm run dev
```

Frontend: http://localhost:5173  
Backend health check: http://localhost:4000/api/health

## Important
This is a clean starter scaffold, not a finished social network or video editor. Existing features such as authentication, database persistence, messaging delivery, media processing, and video export still need implementation.

Do not copy this folder over an existing HOPOMO project without first backing up your current work.
