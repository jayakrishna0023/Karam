FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js ./
COPY public ./public
RUN mkdir /data && chown node:node /data
ENV HOST=0.0.0.0 PORT=5317 DATA_DIR=/data BEHIND_PROXY=1
USER node
CMD ["node", "server.js"]
