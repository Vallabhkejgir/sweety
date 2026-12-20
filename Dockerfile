# Stage 1: Build React SPA
FROM node:22-alpine AS client-builder
WORKDIR /app/client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# Stage 2: Production Node + Express runtime serving API and compiled frontend
FROM node:22-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000

COPY server/package*.json ./server/
RUN npm ci --omit=dev --prefix server

COPY server/src ./server/src
COPY --from=client-builder /app/client/dist ./client/dist

EXPOSE 4000

CMD ["sh", "-c", "node server/src/database/migrate.js && if [ \"$SEED_ON_BOOT\" = \"true\" ]; then node server/src/database/seed.js; fi && node server/src/server.js"]
