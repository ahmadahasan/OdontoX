FROM node:20-bookworm-slim AS deps
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci

FROM deps AS dev
COPY frontend ./
COPY shared /app/shared
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0"]

FROM deps AS build
ARG VITE_API_BASE_URL=http://localhost:5000/api
ARG VITE_GOOGLE_CLIENT_ID=
ARG VITE_GOOGLE_MAPS_API_KEY=
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_GOOGLE_CLIENT_ID=$VITE_GOOGLE_CLIENT_ID
ENV VITE_GOOGLE_MAPS_API_KEY=$VITE_GOOGLE_MAPS_API_KEY
COPY frontend ./
COPY shared /app/shared
RUN npm run build

FROM nginx:1.27-alpine AS production
COPY --from=build /app/frontend/dist /usr/share/nginx/html
COPY frontend/nginx.conf /etc/nginx/conf.d/default.conf
COPY frontend/public/env.template.js /etc/nginx/templates/env.template.js
COPY frontend/docker-entrypoint.d/40-odontox-env.sh /docker-entrypoint.d/40-odontox-env.sh
RUN chmod +x /docker-entrypoint.d/40-odontox-env.sh
EXPOSE 80
