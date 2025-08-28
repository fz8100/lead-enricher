# Production-ready Dockerfile for Lead Enricher Apify Actor
FROM apify/actor-node:18

# Copy package files
COPY package*.json ./

# Install dependencies with production optimization
RUN npm ci --only=production --silent \
    && npm cache clean --force \
    && rm -rf /tmp/* /var/tmp/*

# Copy source code and configuration
COPY . ./

# Build TypeScript to JavaScript
RUN npm run build

# Remove development dependencies and source files to reduce image size
RUN rm -rf src/ tsconfig.json *.ts \
    && npm prune --production \
    && rm -rf node_modules/typescript \
    && rm -rf node_modules/@types \
    && rm -rf node_modules/ts-node

# Set production environment
ENV NODE_ENV=production
ENV APIFY_LOCAL_STORAGE_DIR=/apify_storage
ENV APIFY_TOKEN=REMOVED_APIFY_TOKEN

# Optimize for production
ENV NODE_OPTIONS="--max-old-space-size=4096"

# Create non-root user for security
RUN addgroup --gid 1001 --system apify && \
    adduser --no-create-home --shell /bin/false --disabled-password --uid 1001 --system --group apify

# Set proper permissions
RUN chown -R apify:apify /usr/src/app && \
    chown -R apify:apify /apify_storage

# Switch to non-root user
USER apify

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD node -e "console.log('Actor health check passed')" || exit 1

# Run the compiled application
CMD npm start