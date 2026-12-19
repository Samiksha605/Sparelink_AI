FROM node:22-bookworm-slim AS build
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci --include=dev
COPY frontend/ ./
RUN npm run build

FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev && mkdir -p uploads && chown node:node uploads
COPY app.js server.js ./
COPY images/ images/
COPY config/ config/
COPY controllers/ controllers/
COPY middleware/ middleware/
COPY models/ models/
COPY routes/ routes/
COPY services/ services/
COPY utils/ utils/
COPY --from=build /app/frontend/dist frontend/dist
USER node
ENV NODE_ENV=production PORT=5000
EXPOSE 5000
CMD ["node","server.js"]
