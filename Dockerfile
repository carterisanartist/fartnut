# syntax=docker/dockerfile:1

FROM node:22-bookworm-slim AS deps
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json* ./
RUN npm install --omit=dev

FROM node:22-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
ENV DATA_DIR=/data

COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY server ./server
COPY index.html styles.css og-card.jpg og-card.png ads.txt favicon.svg ./
COPY robots.txt sitemap.xml google10e81272a9d712c4.html dashboard.html ./
COPY js ./js
COPY CHANGELOG_CHAOS.md ./CHANGELOG_CHAOS.md

RUN mkdir -p /data && chown -R node:node /data /app
USER node

EXPOSE 8080
CMD ["node", "server/index.js"]
