FROM node:22-bookworm-slim AS dependencies
ENV CI=true
WORKDIR /app
RUN npm install --global pnpm@10.15.1
COPY package.json pnpm-lock.yaml ./
# The project's prepare script needs the source. Build explicitly below.
RUN pnpm install --frozen-lockfile --ignore-scripts --prod

FROM dependencies AS build
RUN pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json ./
COPY scripts/ ./scripts/
COPY src/ ./src/
RUN pnpm run build

FROM node:22-bookworm-slim
ENV NODE_ENV=production \
    PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
RUN apt-get update \
    && apt-get install -y --no-install-recommends chromium ca-certificates fonts-noto-cjk \
    && rm -r /var/lib/apt/lists/* \
    && install -d -o node -g node -m 700 /home/node/.nlobby /downloads
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist/
USER node
WORKDIR /downloads
ENTRYPOINT ["node", "/app/dist/index.js"]
CMD ["--help"]
