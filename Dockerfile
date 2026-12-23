FROM docker.io/library/node:22-bookworm-slim AS client
WORKDIR /client
COPY client/package*.json ./
RUN npm ci
COPY client/ ./
# The API serves these files, so it is reached at the same address.
RUN VITE_API_URL=/api npm run build

FROM docker.io/library/node:22-bookworm-slim
WORKDIR /app/server
COPY server/package*.json ./
RUN npm ci
COPY server/ ./
RUN npm run db:generate
COPY --from=client /client/dist /app/client/dist
RUN mkdir /data && chown node:node /data
USER node
EXPOSE 5000
CMD ["sh", "/app/server/docker-start.sh"]
