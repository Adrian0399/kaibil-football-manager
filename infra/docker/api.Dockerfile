# Imagen de la API. Se construye desde la raíz del repositorio.
FROM node:22-bookworm-slim AS build
RUN npm install -g pnpm@12.10.1
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@kaibil/api..."
RUN pnpm --filter @kaibil/api build
# Solo las dependencias de producción, sin enlaces al monorepo
RUN pnpm --filter @kaibil/api deploy --prod --legacy /out && rm -rf /out/dist && cp -r apps/api/dist /out/dist

FROM node:22-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out/package.json ./
COPY --from=build /out/node_modules ./node_modules
COPY --from=build /out/dist ./dist
RUN mkdir -p /data && chown node:node /data
USER node
EXPOSE 4000
CMD ["node", "dist/main.js"]
