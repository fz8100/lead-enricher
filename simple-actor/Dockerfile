FROM apify/actor-node:20

COPY --chown=myuser:myuser package*.json ./

RUN npm --quiet set progress=false \
    && npm ci --production --silent --no-audit --no-fund \
    && echo "Installed NPM packages:" \
    && (npm list --production --all || true) \
    && echo "Node.js version:" \
    && node --version \
    && echo "NPM version:" \
    && npm --version \
    && rm -r ~/.npm

COPY --chown=myuser:myuser . ./

USER myuser

CMD npm start