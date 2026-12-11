# React (Vite) frontend: build static files with Node, serve them with Nginx.

# ---- 1. Build ----
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
# Skip the large Cypress binary download; it is only needed for running tests.
ENV CYPRESS_INSTALL_BINARY=0
RUN npm ci
COPY . .
RUN npm run build

# ---- 2. Serve ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
