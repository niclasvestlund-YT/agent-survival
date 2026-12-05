FROM node:24-slim
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
COPY web ./web
COPY vendor ./vendor
# World state + LLM cost log live in /app/data -> mount a persistent volume here.
RUN mkdir -p /app/data
EXPOSE 8080
CMD ["node", "src/server.js"]
