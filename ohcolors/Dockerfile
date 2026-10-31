# 使用本机已经打好的 dist，镜像里不再编译。
# 先在本机执行: npm run build
FROM nginx:1.27-alpine

RUN apk add --no-cache curl \
    && mkdir -p /var/cache/nginx/images \
    && chown -R nginx:nginx /var/cache/nginx

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY dist /usr/share/nginx/html

EXPOSE 80 443

CMD ["nginx", "-g", "daemon off;"]
