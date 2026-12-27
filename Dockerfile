FROM --platform=$BUILDPLATFORM node:26-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
ARG COMMIT
RUN COMMIT=$COMMIT npm run build && npm prune --omit=dev --no-audit --no-fund \
 && cd src/themes && for t in */about.ts; do mkdir -p /app/about/$(dirname $t) && cp $t /app/about/$t; done

FROM node:26-alpine
LABEL org.opencontainers.image.source=https://github.com/savemosca/homelab-universe
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8420 UNIVERSE_CONFIG=/config/universe.yaml MODELS_DIR=/models
# npm is not needed to run, and brings packages of its own.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY package.json ./
COPY shared shared
COPY server server
# What each theme is called and what its signs mean, as plain data.
COPY --from=build /app/about src/themes
# A new volume takes over the owner of the folder it covers.
RUN mkdir /history && chown 1000:1000 /history
USER 1000:1000
EXPOSE 8420
HEALTHCHECK --interval=30s --start-period=60s CMD ["node", "-e", "fetch(`http://127.0.0.1:${process.env.PORT}/api/health`).then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server/index.ts"]
