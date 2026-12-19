# Integrated SpareLink

The Express service hosts the Vite build and API on one origin. The original root HTML references a missing src/main.js and is retained for reference. Use frontend/ for the active React client.

## Production

Use the root Dockerfile or Node 22. For a Node host run `npm ci --include=dev && npm ci --prefix frontend --include=dev && npm run build` and start with `npm start`. Set these runtime variables on the host.

- NODE_ENV=production
- MONGO_URI pointing to a writable MongoDB replica set with transactions, preferably a separate database for the demo
- JWT_SECRET generated independently for production, at least 32 random bytes
- CORS_ORIGIN matching the HTTPS application origin exactly, including scheme and excluding a trailing slash
- PORT supplied by the host or 5000

Use /api/health for liveness and verify database is connected before opening registration. Mount writable persistent storage at /app/uploads for uploaded images. Avoid scaling across processes without shared storage and coordinated rate limiting. Keep credentials out of Git and Vite variables.

The marketplace starts empty. Register a seller, add inventory or download the bulk template, then register a buyer in another browser session. The seller form edits total physical units. The server calculates availability after holds. Use Refresh or allow 15 seconds for changes from other sessions.

## Optional classification

The Python service is separate from the web container. In an isolated Python environment install requirements.txt and run `uvicorn main:app --host 0.0.0.0 --port 8000` on a private network. The model download requires network access and sufficient memory. Set AI_SERVICE_URL on Express to the private origin and AI_IDENTIFY_PATH=/api/image-search. The classifier suggests a category. Signed-in users can send photos to this service when configured. The suggestion is a search term, not evidence of compatibility. No inventory or account details are sent to Python.

The integrated web service serves the eight team images via /api/ai/samples and /api/ai/samples/:id. Keep the images directory in the repository root. Browser comparison uses visual similarity to these references and may reject unfamiliar angles or backgrounds. The browser downloads the English Tesseract runtime and data from /ocr on the same web service when scanning a label. Manual model entry and sample comparison work without the Python service.

## Local checks

With Node 22 and both dependency sets installed, run `npm run build`, `npm test` and `npm run smoke`. Use `npm run smoke:browser` for the same checks plus headless Microsoft Edge. Use `npm run smoke:finder` for the mobile and desktop finder workflows. To test real classification separately, set AI_SERVICE_URL to a loopback Python service and run `node smoke.cjs --classifier --finder`. This checks all eight predictions through Express and submits a bearing photo from both browser layouts. Class predictions may be wrong. Smoke tests use an isolated temporary replica set and download MongoDB on first use. For development use a local MongoDB with .env at repository root, `npm run dev:api` and `npm run dev` in separate terminals.
