# syntax=docker/dockerfile:1

# 1. Build the new Vio UI (app/)
FROM node:22-bookworm-slim AS ui-builder
WORKDIR /ui
COPY app/package.json app/package-lock.json ./
RUN npm ci || npm install
COPY app/ ./

ARG NEXT_PUBLIC_SUPABASE_URL=https://iemhtndbcohncottnpzk.supabase.co
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_BCsKi52sSScTvliBCB_9qQ_tXv7g3DU
ARG VIO_BACKEND_URL=http://127.0.0.1:3002

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV VIO_BACKEND_URL=$VIO_BACKEND_URL

RUN npm run build

# 2. Combined runtime: existing Vio backend (:3002) + new Vio UI (:3000)
FROM node:22-bookworm-slim AS runner

WORKDIR /app/backend

ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
ENV BACKEND_PORT=3002
ENV VIO_BACKEND_URL=http://127.0.0.1:3002

# Install backend dependencies (Debian-slim includes glibc required by sharp)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev || npm install --omit=dev
# Match Next.js runtime exactly to pre-compiled .next chunks while keeping package.json patched for security alerts
RUN npm i next@16.2.6 --no-save

# Copy backend server modules and assets
COPY .next ./.next
COPY public ./public
COPY email-service ./email-service
COPY auth-limit.js auth-pages.js automations-handler.js flows-handler.js invite-signup-handler.js whatsapp-handler.js server.js ./

# Copy built new UI standalone bundle
COPY --from=ui-builder /ui/public /app/ui/public
COPY --from=ui-builder /ui/.next/standalone /app/ui/
COPY --from=ui-builder /ui/.next/static /app/ui/.next/static

# Copy combined launcher
COPY start-all.js /app/start-all.js

# Create data directories for runtime storage and persistent volume
RUN mkdir -p /app/data /app/backend/data

WORKDIR /app
EXPOSE 3000

CMD ["node", "/app/start-all.js"]
