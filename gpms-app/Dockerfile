# Single image: builds the React frontend and serves it from the Node API.
FROM node:24-alpine AS web
WORKDIR /web
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY backend/migrations ./migrations
COPY middleware/*.js /app/middleware/
COPY --from=web /web/dist /app/public
ENV FRONTEND_DIST=/app/public UPLOAD_DIR=/app/uploads PORT=4000
# Mounted volumes replace build-time ownership. Drop privileges before Node starts.
RUN apk add --no-cache su-exec && mkdir -p /app/uploads
EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- "http://127.0.0.1:${PORT:-4000}/api/health" || exit 1
ENTRYPOINT ["sh", "-ec", "chown node:node /app/uploads && exec su-exec node:node \"$@\"", "--"]
CMD ["node", "src/server.js"]
