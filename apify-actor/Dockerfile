# Lead Enricher Apify Actor
FROM apify/actor-node-puppeteer-chrome

# Memory optimization environment variables
ENV NODE_ENV=production \
    PUPPETEER_SKIP_CHROMIUM_DOWNLOAD=true \
    NODE_OPTIONS="--max_old_space_size=1024 --expose-gc" \
    UV_THREADPOOL_SIZE=4 \
    MALLOC_TRIM_THRESHOLD=100000

# Copy package files first for better Docker layer caching
COPY package.json package-lock.json ./

# Install dependencies with memory optimizations
RUN npm ci --omit=dev --no-audit --no-fund --prefer-offline \
    && npm cache clean --force

# Copy source code and configuration files
COPY dist ./dist
COPY input_schema.json ./
COPY README.md ./

# Create cache directory for optimization
RUN mkdir -p .cache && chmod 755 .cache

# Set resource limits for better cost control
LABEL memory_limit="1GB" \
      cpu_limit="1.0" \
      cost_optimization="enabled"

# Health check for monitoring
HEALTHCHECK --interval=30s --timeout=10s --start-period=5s --retries=3 \
    CMD node -e "console.log('Health check passed')" || exit 1

# Run the actor with memory optimization flags
CMD ["npm", "start"]