# ---------- Build stage ----------
    FROM node:22-alpine AS builder
    WORKDIR /app
   
    COPY package*.json ./
    RUN npm install
    ENV NODE_ENV=production
    COPY . .
    RUN npm run build
   
    # ---------- Runtime stage ----------
    FROM node:22-alpine
    WORKDIR /app
   
   
   
    COPY --from=builder /app/package*.json ./
    COPY --from=builder /app/node_modules ./node_modules
    COPY --from=builder /app/.next ./.next
    COPY --from=builder /app/public ./public
    COPY --from=builder /app/lib/templates ./lib/templates
    COPY --from=builder /app/next.config.ts ./
   
    EXPOSE 4444
   
    CMD ["npm", "start"]