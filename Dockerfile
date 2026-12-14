FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV CI=true
COPY package.json pnpm-lock.yaml ./
RUN npm install -g pnpm@10.15.1 && pnpm install --frozen-lockfile --ignore-scripts
COPY tsconfig.json ./
COPY scripts/build.mjs scripts/
COPY src/ src/
RUN pnpm run build && pnpm prune --prod --ignore-scripts

FROM node:22-bookworm-slim
ENV NODE_ENV=production PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium
RUN apt-get update && apt-get install -y --no-install-recommends chromium ca-certificates fonts-noto-cjk \
    && rm -rf /var/lib/apt/lists/* && install -d -o node -g node -m 700 /home/node/.nlobby
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist/index.js ./dist/index.js
USER node
WORKDIR /home/node
ENTRYPOINT ["node", "/app/dist/index.js"]
CMD ["serve", "--http"]
