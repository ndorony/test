@echo off
cd /d "%~dp0.."
if not exist "games\finger-aim.js" cd /d "C:\projects\test"
if not exist "games\finger-aim.js" exit /b 1
python -c "from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler; import webbrowser; server=ThreadingHTTPServer(('127.0.0.1',18765),SimpleHTTPRequestHandler); url='http://127.0.0.1:'+str(server.server_port)+'/#/play/balloon_shooter/0_4_1'; print(url,flush=True); webbrowser.open(url); server.serve_forever()"
if errorlevel 1 pause
