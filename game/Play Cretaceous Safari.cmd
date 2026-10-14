@echo off
setlocal
set "DINO_FILE=%~dp0safari\index.html"
if not exist "%DINO_FILE%" (
  echo Extract the complete DinoStoryGarden folder before playing.
  pause
  exit /b 1
)
set "DINO_URL=file:///%DINO_FILE:\=/%"
set "DINO_PROFILE=%LOCALAPPDATA%\DinoStoryGardenSafari"
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --user-data-dir="%DINO_PROFILE%" --no-first-run --autoplay-policy=no-user-gesture-required --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --user-data-dir="%DINO_PROFILE%" --no-first-run --autoplay-policy=no-user-gesture-required --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --user-data-dir="%DINO_PROFILE%" --no-first-run --autoplay-policy=no-user-gesture-required --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" (
  start "" "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" --user-data-dir="%DINO_PROFILE%" --no-first-run --autoplay-policy=no-user-gesture-required --app="%DINO_URL%" --start-fullscreen
  exit /b
)
start "" "%DINO_FILE%"
