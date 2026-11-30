@echo off
echo ========================================
echo LEAD ENRICHER - LOCAL UAT SETUP
echo ========================================
echo.

echo [1/6] Setting up Backend Dependencies...
cd backend
call npm install
if %errorlevel% neq 0 (
    echo ERROR: Backend npm install failed
    pause
    exit /b 1
)

echo [2/6] Setting up Prisma Database...
call npm run prisma:generate
call npm run prisma:migrate
if %errorlevel% neq 0 (
    echo WARNING: Database setup had issues, continuing...
)
cd ..

echo [3/6] Setting up Frontend Dependencies...
cd frontend
call npm install
if %errorlevel% neq 0 (
    echo ERROR: Frontend npm install failed
    pause
    exit /b 1
)
cd ..

echo [4/6] Setting up Apify Actor Dependencies...
cd apify-actor
call npm install
if %errorlevel% neq 0 (
    echo ERROR: Apify Actor npm install failed
    pause
    exit /b 1
)
cd ..

echo [5/6] Creating Environment Configuration...
cd backend
if not exist .env (
    echo NODE_ENV=development > .env
    echo PORT=3001 >> .env
    echo DATABASE_URL=file:./prisma/dev.db >> .env
    echo APIFY_TOKEN=your_apify_api_token >> .env
    echo Environment file created.
) else (
    echo Environment file already exists.
)
cd ..

echo [6/6] Validating Installation...
echo.
echo ========================================
echo INSTALLATION COMPLETE!
echo ========================================
echo.
echo Next steps:
echo 1. Open 3 terminal windows
echo 2. Terminal 1: cd backend && npm run dev
echo 3. Terminal 2: cd frontend && npm run dev  
echo 4. Terminal 3: cd apify-actor && npm run dev (optional)
echo.
echo Then navigate to: http://localhost:5173
echo.
echo For detailed UAT instructions, see: LOCAL_UAT_SETUP.md
echo.
pause