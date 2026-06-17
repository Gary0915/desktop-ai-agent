@echo off
cd /d "%~dp0.."
node "%CD%\scripts\serve-preview.mjs" > "%CD%\.vite-dev.combined.log" 2>&1
