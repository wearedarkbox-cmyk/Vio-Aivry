# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS runner

WORKDIR /app

# Ensure container binds to all network interfaces for Traefik proxy
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

# Install dependencies (Debian-slim includes glibc required by sharp)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev || npm install --omit=dev
# Match Next.js runtime exactly to pre-compiled .next chunks while keeping package.json patched for security alerts
RUN npm i next@16.2.6 --no-save

# Copy built application assets and server modules
COPY .next ./.next
COPY public ./public
COPY email-service ./email-service
COPY auth-limit.js auth-pages.js automations-handler.js flows-handler.js whatsapp-handler.js server.js ./

# Create data directory for runtime storage and persistent volume
RUN mkdir -p /app/data

EXPOSE 3000

CMD ["node", "server.js"]
