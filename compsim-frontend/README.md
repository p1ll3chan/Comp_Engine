# CompSim Engine frontend

This React/Vite application is a presentation layer around the existing
CompSim Python engine. It does not duplicate solver logic.

## Run locally

Start the existing FastAPI interface from the repository root:

```bash
uvicorn compsim_engine.interface.api:create_app --factory --reload
```

Then run the frontend:

```bash
cd compsim-frontend
npm install
npm run dev
```

Vite proxies `/health`, `/engines`, and `/run` to FastAPI on port 8000. For a
deployed API, set `VITE_COMPSIM_API_URL` to its base URL.

The frontend API layer lives in `src/api`; shared backend response shapes are
in `src/types/api.ts`.
