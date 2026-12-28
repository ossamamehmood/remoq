# Build with apps/web as the Docker context. Run behind a TLS proxy.
FROM node:24-alpine AS deps
WORKDIR /srv
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=ca if [ -f /run/secrets/ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/ca; fi && npm ci --omit=dev --ignore-scripts --no-audit --no-fund --fetch-retries=1

FROM node:24-alpine
WORKDIR /srv
COPY --from=deps /srv/node_modules/ws ./node_modules/ws
COPY --chmod=644 package.json ./
COPY --chmod=644 transport/*.js transport/*.mjs ./
USER node
ENV NODE_ENV=production REMOQ_CONTAINER=1 REMOQ_PUBLIC_IDS=1 REMOQ_ALLOW_RELAY=1 PORT=9080
EXPOSE 9080
CMD ["node","server.js"]
