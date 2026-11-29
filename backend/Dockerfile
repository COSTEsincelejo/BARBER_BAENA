FROM node:20-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev
COPY . .
EXPOSE 4000
# Crea el admin inicial si no existe y luego arranca la API
CMD ["sh", "-c", "node src/scripts/seedAdmin.js; node src/index.js"]
