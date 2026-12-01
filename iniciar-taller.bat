@echo off
setlocal
title Taller - iniciando
cd /d "%~dp0"

rem O terminal do VS Code deixa ELECTRON_RUN_AS_NODE=1, o que faz o Electron
rem rodar como Node puro e quebrar no app.commandLine. Desliga aqui.
set ELECTRON_RUN_AS_NODE=

echo [1/4] Conferindo Python 3.13 e pacotes do backend...
py -3.13 -c "import imageio, skimage, numpy, higra" >nul 2>&1
if errorlevel 1 (
    echo   AVISO: py -3.13 sem imageio/scikit-image/numpy/higra. A segmentacao pode falhar.
) else (
    echo   ok
)

echo [2/4] Conferindo dependencias do Node...
if not exist "node_modules\" (
    call npm install
    if errorlevel 1 (
        echo   ERRO: npm install falhou.
        pause
        exit /b 1
    )
) else (
    echo   ok
)

echo [3/4] Conferindo Ollama (IA local)...
set "OLLAMA_EXE=ollama"
if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" set "OLLAMA_EXE=%LOCALAPPDATA%\Programs\Ollama\ollama.exe"
curl -s -m 2 http://127.0.0.1:11434/api/tags >nul 2>&1
if errorlevel 1 (
    start "Ollama" /min "%OLLAMA_EXE%" serve
    echo   Ollama iniciado em segundo plano.
) else (
    echo   ja estava rodando
)

echo [4/4] Liberando a porta 5173 e abrindo o app...
rem Um Vite antigo preso na 5173 faria o Electron carregar a versao velha.
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":5173 " ^| findstr "LISTENING"') do (
    echo   encerrando processo antigo na porta 5173 ^(PID %%p^)
    taskkill /PID %%p /F >nul 2>&1
)

title Taller
call npm run dev

echo.
echo O app foi fechado.
pause
