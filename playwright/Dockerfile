FROM mcr.microsoft.com/playwright:v1.57.0-noble

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json ./
RUN npm install

# Copy application files
COPY . .

# Expose the server port
EXPOSE 3000

# Add host.docker.internal support for Linux
# Start the screenshot server
CMD ["node", "server.js"]
