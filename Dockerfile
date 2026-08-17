FROM node:22.19.0-bookworm-slim

WORKDIR /audit
COPY package*.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY schema ./schema
COPY config.example.yaml ./config.example.yaml

ENTRYPOINT ["node", "/audit/src/cli.js"]
