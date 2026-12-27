FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG COMMIT
RUN COMMIT=$COMMIT npm run build && npm prune --omit=dev --no-audit --no-fund

FROM node:26-alpine
LABEL org.opencontainers.image.source=https://github.com/savemosca/homelab-universe
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8420 UNIVERSE_CONFIG=/config/universe.yaml
# npm is not needed to run, and brings packages of its own.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json ./
COPY shared shared
COPY server server
# The rules of the map that the server shares.
COPY src/core src/core
COPY src/themes/legends.ts src/themes/legends.ts
COPY src/themes/planets/landmarks.ts src/themes/planets/landmarks.ts
USER 1000:1000
EXPOSE 8420
CMD ["node", "server/index.ts"]
