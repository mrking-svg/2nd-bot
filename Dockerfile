FROM node:20-bookworm-slim

WORKDIR /app

# Native modules (@napi-rs/canvas, sqlite) need build tooling on some arches.
RUN apt-get update -qq \
    && apt-get install -y -qq --no-install-recommends python3 python3-pip make g++ ca-certificates ffmpeg \
    && rm -rf /var/lib/apt/lists/* \
    && python3 -m pip install --no-cache-dir --upgrade yt-dlp || true

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["npm", "start"]
