@echo off
setlocal
set "DINO_FILE=%~dp0index.html"
if not exist "%DINO_FILE%" (
  echo The game file index.html was not found.
  echo Extract the complete DinoStoryGarden folder, then open this launcher again.
  pause
  exit /b 1
)
set "DINO_URL=file:///%DINO_FILE:\=/%"
if exist "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe" --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe" (
  start "" "%LOCALAPPDATA%\Microsoft\Edge\Application\msedge.exe" --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%ProgramFiles%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles%\Google\Chrome\Application\chrome.exe" --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" (
  start "" "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe" --app="%DINO_URL%" --start-fullscreen
  exit /b
)
if exist "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" (
  start "" "%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe" --app="%DINO_URL%" --start-fullscreen
  exit /b
)
start "" "%DINO_FILE%"
exit /b
