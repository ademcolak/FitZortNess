FROM node:24-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
# data ve backups node kullanicisina ait olusur; adlandirilmis volume ilk baglandiginda bu sahipligi devralir.
RUN npm ci --omit=dev && npm cache clean --force \
  && mkdir data backups && chown node:node data backups

# Yalniz calisma icin gereken klasorler kopyalanir; "COPY . ." bilerek yok (gizli dosya imaja girmesin).
COPY src ./src
COPY scripts ./scripts
COPY knowledge ./knowledge
COPY media ./media

ENV DB_PATH=/app/data/fitzortness.db \
    BACKUP_DIR=/app/backups

USER node
CMD ["node", "src/start.js"]
