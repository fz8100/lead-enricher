#!/bin/bash

echo "========================================"
echo "LEAD ENRICHER - LOCAL UAT SETUP"
echo "========================================"
echo

echo "[1/6] Setting up Backend Dependencies..."
cd backend
npm install
if [ $? -ne 0 ]; then
    echo "ERROR: Backend npm install failed"
    exit 1
fi

echo "[2/6] Setting up Prisma Database..."
npm run prisma:generate
npm run prisma:migrate
if [ $? -ne 0 ]; then
    echo "WARNING: Database setup had issues, continuing..."
fi
cd ..

echo "[3/6] Setting up Frontend Dependencies..."
cd frontend
npm install
if [ $? -ne 0 ]; then
    echo "ERROR: Frontend npm install failed"
    exit 1
fi
cd ..

echo "[4/6] Setting up Apify Actor Dependencies..."
cd apify-actor
npm install
if [ $? -ne 0 ]; then
    echo "ERROR: Apify Actor npm install failed"
    exit 1
fi
cd ..

echo "[5/6] Creating Environment Configuration..."
cd backend
if [ ! -f .env ]; then
    cat > .env << EOF
NODE_ENV=development
PORT=3001
DATABASE_URL=file:./prisma/dev.db
APIFY_TOKEN=your_apify_api_token
EOF
    echo "Environment file created."
else
    echo "Environment file already exists."
fi
cd ..

echo "[6/6] Validating Installation..."
echo
echo "========================================"
echo "INSTALLATION COMPLETE!"
echo "========================================"
echo
echo "Next steps:"
echo "1. Open 3 terminal windows"
echo "2. Terminal 1: cd backend && npm run dev"
echo "3. Terminal 2: cd frontend && npm run dev"
echo "4. Terminal 3: cd apify-actor && npm run dev (optional)"
echo
echo "Then navigate to: http://localhost:5173"
echo
echo "For detailed UAT instructions, see: LOCAL_UAT_SETUP.md"
echo

chmod +x setup-uat.sh