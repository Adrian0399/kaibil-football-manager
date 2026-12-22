# Imagen del front. Se construye desde la raíz del repositorio.
FROM node:22-bookworm-slim AS build
RUN npm install -g pnpm@12.10.1
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --filter "@kaibil/web..."
# El tema se fija al construir: cambiar BRAND exige reconstruir la imagen
ARG BRAND=rojo
ENV NEXT_PUBLIC_BRAND=$BRAND NEXT_OUTPUT=standalone API_URL=http://api:4000 NEXT_TELEMETRY_DISABLED=1
RUN pnpm --filter @kaibil/web build

FROM node:22-bookworm-slim
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000 NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/web/.next/standalone ./
COPY --from=build --chown=node:node /repo/apps/web/.next/static ./apps/web/.next/static
COPY --from=build --chown=node:node /repo/apps/web/public ./apps/web/public
USER node
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
