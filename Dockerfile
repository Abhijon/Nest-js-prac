# STAGE 1: BUILD (TypeScript -> JavaScript)
FROM node:22-slim AS build
WORKDIR /app

# Copied before the code, so packages are reinstalled only when they change
COPY package.json package-lock.json ./
RUN npm ci

COPY nest-cli.json tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build

# STAGE 2: PACKAGES NEEDED TO RUN THE APP (no dev packages)
FROM node:22-slim AS deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# STAGE 3: FINAL IMAGE
FROM node:22-slim
WORKDIR /app

ENV NODE_ENV=production

COPY package.json ./
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist

# Do not run the app as root
USER node

EXPOSE 3000

CMD ["node", "dist/main.js"]
