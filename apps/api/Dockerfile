FROM node:22-bookworm-slim AS base
WORKDIR /app

RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1

FROM base AS deps

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json

RUN npm ci

COPY packages/shared packages/shared
COPY apps/api apps/api

RUN npm run db:generate --workspace=@repo/api

FROM deps AS dev

RUN npm run build:shared

EXPOSE 4000

CMD ["sh", "-c", "eval \"$(node -e 'const rw=(raw,fb,host,port)=>{try{const u=new URL(raw||fb);if(u.hostname===\"localhost\"||u.hostname===\"127.0.0.1\"||u.hostname===\"[::1]\"){u.hostname=host;u.port=port;}return u.toString()}catch{return fb}};const sq=s=>\"\\x27\"+String(s).replace(/\\x27/g,\"\\x27\\\\\\x27\\x27\")+\"\\x27\";console.log(\"export DATABASE_URL=\"+sq(rw(process.env.DATABASE_URL,\"postgresql://motorbay:motorbay_dev_password@postgres:5432/motorbay\",\"postgres\",\"5432\")));console.log(\"export REDIS_URL=\"+sq(rw(process.env.REDIS_URL,\"redis://redis:6379\",\"redis\",\"6379\")));')\" && npm run build:shared && ./node_modules/.bin/prisma migrate deploy --schema=apps/api/prisma/schema.prisma && if [ \"${SEED_ON_START:-false}\" = \"true\" ]; then npm run db:seed --workspace=@repo/api; fi && (npx --workspace=@repo/shared tsc --watch --preserveWatchOutput --watchFile dynamicPriorityPolling &) && exec npm run dev --workspace=@repo/api"]

FROM deps AS builder

RUN npm run build:shared \
  && npm run build:api \
  && npm run build:seed --workspace=@repo/api

FROM base AS runner
WORKDIR /app

COPY --chown=node:node --from=builder /app/package.json ./package.json
COPY --chown=node:node --from=builder /app/node_modules ./node_modules
COPY --chown=node:node --from=builder /app/packages/shared/package.json ./packages/shared/package.json
COPY --chown=node:node --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --chown=node:node --from=builder /app/apps/api/package.json ./apps/api/package.json
COPY --chown=node:node --from=builder /app/apps/api/dist ./apps/api/dist
COPY --chown=node:node --from=builder /app/apps/api/dist-seed ./apps/api/dist-seed
COPY --chown=node:node --from=builder /app/apps/api/prisma ./apps/api/prisma

USER node

EXPOSE 4000

CMD ["sh", "-c", "eval \"$(node -e 'const rw=(raw,fb,host,port)=>{try{const u=new URL(raw||fb);if(u.hostname===\"localhost\"||u.hostname===\"127.0.0.1\"||u.hostname===\"[::1]\"){u.hostname=host;u.port=port;}return u.toString()}catch{return fb}};const sq=s=>\"\\x27\"+String(s).replace(/\\x27/g,\"\\x27\\\\\\x27\\x27\")+\"\\x27\";console.log(\"export DATABASE_URL=\"+sq(rw(process.env.DATABASE_URL,\"postgresql://motorbay:motorbay_dev_password@postgres:5432/motorbay\",\"postgres\",\"5432\")));console.log(\"export REDIS_URL=\"+sq(rw(process.env.REDIS_URL,\"redis://redis:6379\",\"redis\",\"6379\")));')\" && ./node_modules/.bin/prisma migrate deploy --schema=apps/api/prisma/schema.prisma && if [ \"${SEED_ON_START:-false}\" = \"true\" ]; then node apps/api/dist-seed/prisma/seed.js; fi && exec node apps/api/dist/server.js"]
