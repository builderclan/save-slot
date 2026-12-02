# syntax=docker/dockerfile:1

# Base Alpine image with libc6-compat for Turbopack & Next.js compatibility
FROM node:22-alpine AS base
RUN apk add --no-cache libc6-compat
WORKDIR /app

# Dependencies stage
FROM base AS deps
WORKDIR /app

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate

# Copy dependency manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* ./

# Install dependencies strictly matching the lockfile with build cache
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile

# Builder stage
FROM base AS builder
WORKDIR /app

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.14.0 --activate

COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Build-time public arguments for client-side bundle inlining
ARG NEXT_PUBLIC_SUPABASE_URL
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY
ARG NEXT_PUBLIC_CAMPUS_NAME
ARG NEXT_PUBLIC_CAMPUS_SHORT_NAME
ARG NEXT_PUBLIC_CAMPUS_SLUG
ARG NEXT_PUBLIC_CAMPUS_TIMEZONE
ARG NEXT_PUBLIC_CAMPUS_EMAIL_DOMAIN
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_APP_URL
ARG NEXT_PUBLIC_ENABLE_DEMO_LOGINS=false

ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_CAMPUS_NAME=$NEXT_PUBLIC_CAMPUS_NAME
ENV NEXT_PUBLIC_CAMPUS_SHORT_NAME=$NEXT_PUBLIC_CAMPUS_SHORT_NAME
ENV NEXT_PUBLIC_CAMPUS_SLUG=$NEXT_PUBLIC_CAMPUS_SLUG
ENV NEXT_PUBLIC_CAMPUS_TIMEZONE=$NEXT_PUBLIC_CAMPUS_TIMEZONE
ENV NEXT_PUBLIC_CAMPUS_EMAIL_DOMAIN=$NEXT_PUBLIC_CAMPUS_EMAIL_DOMAIN
ENV NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_ENABLE_DEMO_LOGINS=$NEXT_PUBLIC_ENABLE_DEMO_LOGINS
ENV NEXT_TELEMETRY_DISABLED=1
ENV NODE_ENV=production
ENV DOCKER_BUILD=true

RUN pnpm build

# Production runner stage
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# Create non-root user and group
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

# Copy static assets
COPY --from=builder /app/public ./public

# Prepare .next folder with appropriate permissions
RUN mkdir .next && chown nextjs:nodejs .next

# Copy standalone build and static assets
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
