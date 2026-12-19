FROM node:24-bookworm-slim
WORKDIR /app
RUN mkdir /app/data && chown node:node /app/data
COPY public public
COPY server.mjs package.json backup.mjs ./
USER node
ENV HOST=0.0.0.0 PORT=3000 SECURE=1
EXPOSE 3000
CMD ["node","server.mjs"]
