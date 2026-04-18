FROM mcr.microsoft.com/playwright:v1.56.0-noble
WORKDIR /app/lite
COPY package.json package-lock.json ./
RUN npm ci
COPY . ./
ENV NODE_ENV=production
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
VOLUME ["/app/data"]
CMD ["npm", "run", "schedule"]
