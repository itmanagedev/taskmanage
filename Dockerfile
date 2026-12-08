# Etapa 1: Build da aplicação React + Vite
FROM node:22-alpine AS builder

WORKDIR /app

# Copia arquivos de dependências primeiro para aproveitar cache do Docker
COPY package.json ./
RUN npm install --legacy-peer-deps

# Copia o restante do projeto e gera o bundle de produção
COPY . .
RUN npm run build

# Etapa 2: Servidor Nginx leve para servir os arquivos estáticos no EasyPanel
FROM nginx:1.27-alpine AS runner

# Remove configuração padrão e aplica configuração SPA otimizada
RUN rm -rf /usr/share/nginx/html/*
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
