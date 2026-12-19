"""브라우저 종료 대신 검사 결과 요소를 기다리는 Chrome DevTools 검사 실행기."""
import json, os, subprocess, sys, time, urllib.parse, urllib.request
from pathlib import Path


def check_page(chrome, profile, url, options=(), timeout=240):
    import websocket
    profile = Path(profile); profile.mkdir(parents=True, exist_ok=True)
    log = profile.parent / (profile.name + '-chrome.log')
    ws = None
    with log.open('wb') as stderr:
        proc = subprocess.Popen([chrome, '--headless=new', '--disable-gpu', '--no-sandbox',
            '--disable-dev-shm-usage', '--disable-background-networking', '--no-first-run',
            '--remote-debugging-port=0', '--user-data-dir=' + str(profile), *options, 'about:blank'],
            stdout=subprocess.DEVNULL, stderr=stderr,
            creationflags=subprocess.CREATE_NO_WINDOW if os.name == 'nt' else 0)
        try:
            ready = time.monotonic() + 30
            port = None
            while time.monotonic() < ready:
                if proc.poll() is not None:
                    raise RuntimeError('브라우저가 검사 시작 전에 종료됐습니다.')
                try:
                    port = int((profile / 'DevToolsActivePort').read_text().splitlines()[0]); break
                except (OSError, ValueError, IndexError): time.sleep(.1)
            if not port: raise TimeoutError('브라우저의 검사 연결이 준비되지 않았습니다.')
            request = urllib.request.Request('http://127.0.0.1:%d/json/new?%s' % (port, urllib.parse.quote(url, safe='')), method='PUT')
            with urllib.request.urlopen(request, timeout=10) as response: target = json.load(response)
            ws = websocket.create_connection(target['webSocketDebuggerUrl'], timeout=10,
                suppress_origin=True, http_no_proxy=['127.0.0.1', 'localhost'])
            sequence = 0
            def command(method, params=None):
                nonlocal sequence
                sequence += 1
                ws.send(json.dumps({'id':sequence,'method':method,'params':params or {}}))
                while True:
                    message = json.loads(ws.recv())
                    if message.get('id') != sequence: continue
                    if 'error' in message: raise RuntimeError(str(message['error']))
                    return message.get('result', {})
            command('Runtime.enable'); command('Page.bringToFront')
            deadline = time.monotonic() + timeout
            expression = '({output:document.getElementById("testout")?.textContent||"",progress:window.__testProgress||null})'
            next_log = time.monotonic() + 15
            while time.monotonic() < deadline:
                try:
                    result = command('Runtime.evaluate', {'expression':expression,'returnByValue':True})
                except RuntimeError as error:
                    if 'context' in str(error).lower():
                        time.sleep(.2); continue
                    raise
                if result.get('exceptionDetails'): raise RuntimeError(str(result['exceptionDetails']))
                value = result.get('result', {}).get('value', {})
                if value.get('output'): return value['output']
                if time.monotonic() >= next_log:
                    print('  브라우저 검사 진행:', value.get('progress') or '결과 대기', flush=True)
                    next_log = time.monotonic() + 15
                time.sleep(.2)
            raise TimeoutError('브라우저가 제한 시간 안에 검사 결과를 만들지 못했습니다.')
        except Exception:
            print(log.read_text(encoding='utf-8',errors='replace')[-4000:], file=sys.stderr, flush=True)
            raise
        finally:
            if ws:
                try: ws.send(json.dumps({'id':999999,'method':'Browser.close'})); ws.close(timeout=1)
                except Exception: pass
            try: proc.wait(timeout=5)
            except subprocess.TimeoutExpired: proc.kill(); proc.wait(timeout=5)
    log.unlink(missing_ok=True)
