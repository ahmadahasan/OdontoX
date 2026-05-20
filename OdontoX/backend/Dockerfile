FROM node:20-bookworm-slim

WORKDIR /app

ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

RUN mkdir -p uploads/xrays uploads/profiles uploads/analyses uploads/doctor-ai logs

EXPOSE 5000

CMD ["npm", "start"]
