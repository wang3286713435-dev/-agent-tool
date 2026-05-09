FROM node:20-alpine

WORKDIR /app

COPY package.json ./
COPY README.md ./
COPY .env.example ./
COPY agent-app.manifest.json ./
COPY Dockerfile ./
COPY .dockerignore ./
COPY config ./config
COPY docs ./docs
COPY references ./references
COPY scripts ./scripts
COPY src ./src
COPY data ./data

ENV AGENT_PORT=4017

EXPOSE 4017

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4017/agent/status').then((r)=>{if(!r.ok)process.exit(1);}).catch(()=>process.exit(1));"

CMD ["npm", "start"]
