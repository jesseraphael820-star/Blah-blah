#!/usr/bin/env python3
"""Divine AI para Windows: abre a tela do app e deixa a IA usar este PC.

A tela conversa com este programa só por 127.0.0.1 e com um token; nada fica
aberto para a rede. Fechar a janela da Divine encerra o acesso.
"""
import ctypes
import filecmp
import hmac
import json
import os
import secrets
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler
from pathlib import Path

import divine_pc as pc

WIN = pc.WIN
PORT = int(os.environ.get("DIVINE_APP_PORT", "8766"))  # fixa: a tela guarda os dados por endereço
HERE = Path(__file__).resolve().parent
ASSETS = next(p for p in (HERE / "assets", HERE.parent / "app" / "assets") if p.is_dir())
DATA = Path(os.environ.get("DIVINE_DATA") or
            (Path(os.environ["LOCALAPPDATA"]) / "DivineAI-dados" if WIN else Path.home() / ".divine-ai"))
TYPES = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".webp": "image/webp"}
FILES = {"/" + p.name: p for p in ASSETS.iterdir() if p.suffix in TYPES}
FILES["/"] = ASSETS / "index.html"
SCREEN_TOOLS = {"screenshot", "click", "scroll", "type_text", "press_keys"}


def load_token():
    f = DATA / "token"
    try:
        t = f.read_text().strip()
        if len(t) == 64:
            return t
    except OSError:
        pass
    t = secrets.token_hex(32)
    fd = os.open(str(f), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as h:
        h.write(t)
    return t


# ---------- janela ----------
def own_windows():
    if not WIN:
        return []
    from ctypes import wintypes
    u, found = ctypes.windll.user32, []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def each(h, _):
        title, cls = ctypes.create_unicode_buffer(64), ctypes.create_unicode_buffer(64)
        u.GetWindowTextW(wintypes.HWND(h), title, 64)
        u.GetClassNameW(wintypes.HWND(h), cls, 64)
        if u.IsWindowVisible(wintypes.HWND(h)) and title.value == "Divine AI" and cls.value.startswith("Chrome_WidgetWin"):
            found.append(wintypes.HWND(h))
        return True

    u.EnumWindows(each, 0)
    return found


def hide_window():
    """Sai da frente para a IA ver, clicar e digitar no programa certo, e não nela mesma."""
    moved = False
    for h in own_windows():
        if not ctypes.windll.user32.IsIconic(h):
            ctypes.windll.user32.ShowWindow(h, 6)
            moved = True
    if moved:
        time.sleep(0.4)


def show_window():
    for h in own_windows():
        if ctypes.windll.user32.IsIconic(h):
            ctypes.windll.user32.ShowWindow(h, 9)
        ctypes.windll.user32.SetForegroundWindow(h)


# ---------- internet ----------
class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_):
        return None


OPENER = urllib.request.build_opener(NoRedirect)


def fetch(q):
    if not str(q["url"]).startswith("https://"):
        return 0, b"Endereco invalido"
    headers = dict(q["headers"], **{"User-Agent": "DivineAI/1.1"})
    req = urllib.request.Request(q["url"], method=q["method"], headers=headers, data=q["body"].encode("utf-8") if q["body"] else None)
    try:
        with OPENER.open(req, timeout=300) as r:
            return r.status, r.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()
    except (OSError, ValueError) as e:
        return 0, str(getattr(e, "reason", e)).encode("utf-8")


# ---------- servidor local ----------
class Handler(BaseHTTPRequestHandler):
    server_version = "DivineAI"
    sys_version = ""
    token = ""

    def log_message(self, *_):
        pass

    def out(self, code, data=b"", kind="text/plain; charset=utf-8", status=None):
        self.send_response(code)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        if status is not None:
            self.send_header("X-Status", str(status))
        self.end_headers()
        try:
            self.wfile.write(data)
        except OSError:
            pass  # a tela cancelou

    def local(self):
        return self.headers.get("Host") == "127.0.0.1:%d" % PORT

    def do_GET(self):
        f = FILES.get(self.path)
        if not self.local() or not f:
            return self.out(404)
        self.out(200, f.read_bytes(), TYPES[f.suffix])

    def do_POST(self):
        given = self.headers.get("X-Divine-Token", "").encode("utf-8", "replace")
        if not self.local() or not hmac.compare_digest(given, self.token.encode()):
            return self.out(403, "sem permissão; feche e abra a Divine AI de novo".encode())
        try:
            size = int(self.headers.get("Content-Length", ""))
            if not 0 <= size <= 40_000_000:
                raise ValueError
            q = json.loads(self.rfile.read(size).decode("utf-8"))
        except ValueError:
            return self.out(400)
        if self.path == "/b/http":
            status, data = fetch(q)
            return self.out(200, data, status=status)
        if self.path == "/b/tool":
            return self.out(200, json.dumps(self.tool(q), ensure_ascii=False).encode("utf-8"), status=200)
        if self.path == "/b/cancel":
            p = pc.CURRENT
            if p:
                pc.kill_tree(p)
            return self.out(200)
        if self.path == "/b/show":
            show_window()
            return self.out(200)
        self.out(404)

    @staticmethod
    def tool(q):
        name, args = q.get("name"), q.get("args") or {}
        if name != "info":
            print("[%s] %s %s" % (time.strftime("%H:%M:%S"), name, json.dumps(args, ensure_ascii=False)[:300]), flush=True)
        try:
            if name not in pc.TOOLS:
                raise RuntimeError("Ferramenta desconhecida: %s" % name)
            with pc.LOCK:
                if name in SCREEN_TOOLS:
                    hide_window()
                return pc.TOOLS[name](args)
        except Exception as e:  # o erro volta para a IA
            return {"error": "falta o parâmetro %s" % e if isinstance(e, KeyError) else str(e) or type(e).__name__}


# ---------- início ----------
def browser():
    if os.environ.get("DIVINE_BROWSER") == "none":
        return None
    if WIN:
        for root in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"):
            for exe in (r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"):
                p = Path(os.environ.get(root, "C:\\")) / exe
                if p.is_file():
                    return str(p)
        return None
    return shutil.which("google-chrome") or shutil.which("chromium")


def install():
    """Copia a pasta para o perfil do usuário, cria os atalhos e abre. Não precisa de administrador."""
    dest = Path(os.environ["LOCALAPPDATA"]) / "DivineAI"
    print("Instalando em %s ..." % dest, flush=True)
    for src in HERE.rglob("*"):
        if not src.is_file() or "__pycache__" in src.parts:
            continue
        out = dest / src.relative_to(HERE)
        if out.is_file() and filecmp.cmp(src, out, shallow=False):
            continue  # igual, inclusive o Python em uso por uma Divine aberta
        out.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(src, out)
    py = dest / "python" / "python.exe"
    try:
        shortcuts(dest, py)
        print("Pronto: o atalho Divine AI está na Área de Trabalho.")
    except Exception as e:
        print("Instalada, mas sem os atalhos: %s\nPara abrir, use %s" % (e, dest / "divine_app.py"))
    subprocess.Popen([str(py), "-E", "-s", str(dest / "divine_app.py")], cwd=str(dest),
                     creationflags=subprocess.CREATE_NEW_CONSOLE)
    print("Abrindo a Divine AI...")
    time.sleep(4)


def shortcuts(home, py):
    """Atalhos na Área de Trabalho e no menu Iniciar."""
    q = lambda s: "'" + str(s).replace("'", "''") + "'"
    script = "$ErrorActionPreference='Stop'; $w=New-Object -ComObject WScript.Shell; $m=[Environment]::GetFolderPath('Programs'); $d=[Environment]::GetFolderPath('Desktop');\n"
    for folder, name, target, style in (("$d", "Divine AI", "divine_app.py", 7), ("$m", "Divine AI", "divine_app.py", 7),
                                        ("$m", "Divine AI - Acesso pelo celular", "divine_pc.py", 1)):
        script += ("$s=$w.CreateShortcut((Join-Path %s %s)); $s.TargetPath=%s; $s.Arguments=%s; $s.WorkingDirectory=%s; "
                   "$s.IconLocation=%s; $s.WindowStyle=%d; $s.Save();\n") % (
            folder, q(name + ".lnk"), q(py), q('-E -s "%s"' % (home / target)), q(home), q(home / "divine.ico"), style)
    pc.ps(script)


def main():
    for s in (sys.stdout, sys.stderr):
        s.reconfigure(encoding="utf-8", errors="replace")
    if "--instalar" in sys.argv:
        return install()
    DATA.mkdir(parents=True, exist_ok=True)
    if WIN:
        ctypes.windll.user32.SetProcessDPIAware()
    Handler.token = load_token()
    url = "http://127.0.0.1:%d/#%s" % (PORT, Handler.token)
    exe = browser()
    args = [exe, "--app=" + url, "--user-data-dir=" + str(DATA / "perfil"), "--window-size=1100,800",
            "--no-first-run", "--no-default-browser-check", "--disable-background-mode",
            "--disable-extensions"]  # extensão alheia não pode ler a chave nem a conversa
    try:
        server = pc.Server(("127.0.0.1", PORT), Handler)
    except OSError:
        # Já está aberta: só traz a janela
        if own_windows():
            return show_window()
        sys.exit("A porta %d está ocupada. Feche a outra janela da Divine AI e tente de novo." % PORT)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print("Divine AI aberta. Feche a janela dela (ou esta) para desligar. Ações da IA:\n", flush=True)
    start = time.time()
    if exe:
        subprocess.Popen(args).wait()
    elif os.environ.get("DIVINE_BROWSER") != "none":
        webbrowser.open(url)
    # Sem janela própria para acompanhar, vale enquanto esta ficar aberta.
    while not exe or time.time() - start < 5 or own_windows():
        time.sleep(1)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
