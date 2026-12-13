@echo off
rem Starts (or restarts) Claude Sessions and opens it in your browser (Windows). Double-click it, or run it in a terminal.
rem   set CLAUDE_SESSIONS_PORT=4568 ^& startServer.cmd    use another port (default 4567)
cd /d "%~dp0"
where node >nul 2>nul || (echo Claude Sessions didn't start: Node.js was not found. Install it from https://nodejs.org and try again. & pause & exit /b 1)
node start.cjs
if errorlevel 1 pause
