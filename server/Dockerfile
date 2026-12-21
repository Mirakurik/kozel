# ---- Сборка TypeScript ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ---- Рантайм ----
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
# Hugging Face Spaces ожидает приложение на порту 7860
ENV PORT=7860
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
EXPOSE 7860
CMD ["node", "dist/index.js"]
