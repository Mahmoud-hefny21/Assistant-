FROM node:24-bookworm-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates openssl && rm -rf /var/lib/apt/lists/*
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run generate && npm run check && npm run build
FROM build AS migrations
CMD ["npm","run","db"]
FROM build AS dependencies
RUN npm prune --omit=dev
FROM node:24-bookworm-slim AS runtime
WORKDIR /app
COPY --from=dependencies /app/node_modules ./node_modules
COPY --from=build /app/apps/api/src ./apps/api/src
COPY --from=build /app/packages ./packages
COPY --from=build /app/dist ./dist
COPY package.json ./
RUN mkdir /data && chown node:node /data
ENV NODE_ENV=production BIND_ADDRESS=0.0.0.0 FILE_ROOT=/data
USER node
EXPOSE 3000
CMD ["node","--import","tsx","apps/api/src/server.ts"]