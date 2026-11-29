FROM oven/bun:1.3
WORKDIR /app
COPY package.json bun.lock tsconfig.json ./
RUN bun install --frozen-lockfile
COPY src ./src
COPY public ./public
EXPOSE 7000
CMD ["bun", "run", "start"]