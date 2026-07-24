@echo off
setlocal
cd /d "%~dp0"
set "NODE_EXE=C:\Users\ncros\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"

if not exist "%NODE_EXE%" (
  echo Node.js was not found. Install Node.js 20+ from https://nodejs.org, then run: npm run dev
  pause
  exit /b 1
)

start "TruckStock" http://127.0.0.1:4173
echo TruckStock is starting at http://127.0.0.1:4173
echo Keep this window open while using the app. Press Ctrl+C here to stop it.
"%NODE_EXE%" node_modules\vite\bin\vite.js --host 127.0.0.1 --port 4173
