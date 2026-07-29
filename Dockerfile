FROM node:18-alpine

# Create app directory
WORKDIR /usr/src/app

# Install dependencies first for layer caching
COPY package*.json ./
RUN npm ci --only=production

# Copy local source files
COPY . .

# Expose server port
EXPOSE 3000

# Start application
CMD ["npm", "start"]
