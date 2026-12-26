#!/usr/bin/env python3
"""Divine AI - agente do PC.

Deixa o app Divine AI do SEU celular controlar ESTE computador: comandos,
arquivos, tela, mouse e teclado. Só funciona enquanto esta janela estiver
aberta, só aceita a rede local e exige o código de pareamento.
Python 3.8+, sem dependências.
"""
import base64
import ctypes
import hashlib
import hmac
import ipaddress
import json
import os
import platform
import secrets
import shutil
import signal
import socket
import subprocess
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PORT = int(os.environ.get("DIVINE_PORT", "8765"))
CONFIG = Path(os.environ.get("DIVINE_CONFIG", Path.home() / ".divine-ai-pc.json"))
WIN = os.name == "nt"
MAX_BODY = 8_000_000
MAX_TEXT = 30_000
SHOT_WIDTH = 1280
ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"

LOCK = threading.Lock()   # uma ação por vez
NONCES = {}
NONCE_LOCK = threading.Lock()
CURRENT = None            # comando em andamento, para o botão Parar
SCALE = 1.0               # pixels reais por pixel da última captura


# ---------- código de pareamento ----------
def load_code(new=False):
    if not new:
        try:
            code = json.loads(CONFIG.read_text("utf-8"))["code"]
            if len(code) >= 16:
                return code
        except (OSError, ValueError, KeyError, TypeError):
            pass
    code = "".join(secrets.choice(ALPHABET) for _ in range(16))
    fd = os.open(str(CONFIG), os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        json.dump({"code": code}, f)
    return code


def sign(code, text):
    return hmac.new(code.encode(), text.encode("utf-8"), hashlib.sha256).hexdigest()


def new_nonce():
    now = time.time()
    with NONCE_LOCK:
        for n in [n for n, t in NONCES.items() if now - t > 60]:
            del NONCES[n]
        if len(NONCES) > 500:
            return None
        nonce = secrets.token_hex(16)
        NONCES[nonce] = now
        return nonce


def use_nonce(nonce):
    with NONCE_LOCK:
        t = NONCES.pop(nonce, None)
    return t is not None and time.time() - t <= 60


# ---------- utilidades ----------
def clip(text):
    if len(text) <= MAX_TEXT:
        return text
    half = MAX_TEXT // 2
    return text[:half] + "\n[... %d caracteres cortados ...]\n" % (len(text) - MAX_TEXT) + text[-half:]


def path_of(p):
    return Path(os.path.expandvars(os.path.expanduser(str(p))))


def need(tool):
    if not shutil.which(tool):
        raise RuntimeError("Instale '%s' neste computador para usar esta função." % tool)
    return tool


def ps(script, timeout=30):
    r = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
                       capture_output=True, timeout=timeout, stdin=subprocess.DEVNULL)
    if r.returncode:
        raise RuntimeError(r.stderr.decode("utf-8", "replace")[:800] or "PowerShell falhou")


# ---------- ferramentas ----------
def t_info(_):
    return {"text": json.dumps({
        "sistema": "%s %s" % (platform.system(), platform.release()),
        "computador": platform.node(),
        "pasta_do_usuario": str(Path.home()),
        "shell": "PowerShell" if WIN else "sh",
    }, ensure_ascii=False)}


def kill_tree(p):
    if WIN:
        subprocess.run(["taskkill", "/F", "/T", "/PID", str(p.pid)], capture_output=True)
    else:
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except ProcessLookupError:
            pass


def t_run_command(a):
    global CURRENT
    cmd = str(a["command"])
    timeout = max(1, min(int(a.get("timeout_seconds") or 60), 300))
    cwd = str(path_of(a["cwd"])) if a.get("cwd") else str(Path.home())
    if WIN:
        args = ["powershell", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command",
                "[Console]::OutputEncoding=[Text.Encoding]::UTF8; " + cmd]
        extra = {}
    else:
        args, extra = ["/bin/sh", "-c", cmd], {"start_new_session": True}
    # Saída em arquivo: um programa deixado aberto pelo comando não prende a resposta.
    with tempfile.TemporaryFile() as out:
        p = subprocess.Popen(args, cwd=cwd, stdin=subprocess.DEVNULL, stdout=out, stderr=subprocess.STDOUT, **extra)
        CURRENT, note = p, ""
        try:
            p.wait(timeout)
        except subprocess.TimeoutExpired:
            kill_tree(p)
            p.wait()
            note = "\n[parado: passou de %d s]" % timeout
        finally:
            CURRENT = None
        out.seek(0)
        text = out.read().decode("utf-8", "replace")
    return {"text": clip(text) + note + "\n[código de saída: %s]" % p.returncode}


def t_read_file(a):
    with open(path_of(a["path"]), "rb") as f:
        data = f.read(2_000_000)
    if b"\0" in data[:4096]:
        raise RuntimeError("É um arquivo binário, não dá para ler como texto.")
    return {"text": clip(data.decode("utf-8", "replace"))}


def t_write_file(a):
    p = path_of(a["path"])
    p.parent.mkdir(parents=True, exist_ok=True)
    with open(p, "a" if a.get("append") else "w", encoding="utf-8", newline="") as f:
        f.write(str(a["content"]))
    return {"text": "Salvo em %s" % p}


def t_list_dir(a):
    p = path_of(a.get("path") or "~")
    rows = []
    with os.scandir(p) as it:
        for e in it:
            try:
                rows.append("[pasta] %s" % e.name if e.is_dir() else "%s (%d bytes)" % (e.name, e.stat().st_size))
            except OSError:
                rows.append("%s (sem acesso)" % e.name)
    rows.sort(key=str.lower)
    return {"text": clip("%s\n%s" % (p, "\n".join(rows) or "(vazia)"))}


def t_open(a):
    target = str(a["target"])
    if WIN:
        os.startfile(os.path.expandvars(target))
    else:
        opener = "open" if sys.platform == "darwin" else need("xdg-open")
        subprocess.Popen([opener, os.path.expanduser(target)], stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    return {"text": "Aberto: " + target}


WIN_SHOT = r"""
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing,System.Windows.Forms
Add-Type -Name U -Namespace D -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[void][D.U]::SetProcessDPIAware()
$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$i=New-Object System.Drawing.Bitmap $b.Width,$b.Height
$g=[System.Drawing.Graphics]::FromImage($i)
$g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size)
$w=[Math]::Min($b.Width,__W__); $h=[int]($b.Height*$w/$b.Width)
$o=New-Object System.Drawing.Bitmap $i,$w,$h
$o.Save('__F__',[System.Drawing.Imaging.ImageFormat]::Jpeg)
"""


def jpeg_size(data):
    i = 2
    while i + 9 < len(data):
        if data[i] != 0xFF:
            i += 1
            continue
        m = data[i + 1]
        if 0xC0 <= m <= 0xCF and m not in (0xC4, 0xC8, 0xCC):
            return int.from_bytes(data[i + 7:i + 9], "big"), int.from_bytes(data[i + 5:i + 7], "big")
        if m == 0xFF:
            i += 1
        elif 0xD0 <= m <= 0xD9:
            i += 2
        else:
            i += 2 + int.from_bytes(data[i + 2:i + 4], "big")
    raise RuntimeError("Captura inválida")


def screen_width():
    if WIN:
        return ctypes.windll.user32.GetSystemMetrics(0)
    if sys.platform == "darwin":
        return None
    out = subprocess.run([need("xdotool"), "getdisplaygeometry"], capture_output=True, text=True, timeout=10)
    return int(out.stdout.split()[0])


def t_screenshot(_):
    global SCALE
    with tempfile.TemporaryDirectory() as d:
        f = os.path.join(d, "s.jpg")
        if WIN:
            ps(WIN_SHOT.replace("__W__", str(SHOT_WIDTH)).replace("__F__", f.replace("'", "''")))
        elif sys.platform == "darwin":
            subprocess.run(["screencapture", "-x", "-m", "-t", "jpg", f], check=True, timeout=20)
            subprocess.run(["sips", "--resampleWidth", str(SHOT_WIDTH), f], check=True, timeout=20, capture_output=True)
        else:
            subprocess.run([need("import"), "-window", "root", "-resize", "%dx>" % SHOT_WIDTH, f], check=True, timeout=20)
        data = Path(f).read_bytes()
    w, h = jpeg_size(data)
    real = screen_width()
    SCALE = real / w if real else 1.0
    return {"text": "Captura da tela: %dx%d. Use as coordenadas desta imagem." % (w, h),
            "image": base64.b64encode(data).decode()}


# ---------- mouse e teclado ----------
if WIN:
    from ctypes import wintypes

    ULONG_PTR = ctypes.c_size_t

    class MOUSEINPUT(ctypes.Structure):
        _fields_ = [("dx", wintypes.LONG), ("dy", wintypes.LONG), ("mouseData", wintypes.DWORD),
                    ("dwFlags", wintypes.DWORD), ("time", wintypes.DWORD), ("dwExtraInfo", ULONG_PTR)]

    class KEYBDINPUT(ctypes.Structure):
        _fields_ = [("wVk", wintypes.WORD), ("wScan", wintypes.WORD), ("dwFlags", wintypes.DWORD),
                    ("time", wintypes.DWORD), ("dwExtraInfo", ULONG_PTR)]

    class _U(ctypes.Union):
        _fields_ = [("mi", MOUSEINPUT), ("ki", KEYBDINPUT)]

    class INPUT(ctypes.Structure):
        _anonymous_ = ("u",)
        _fields_ = [("type", wintypes.DWORD), ("u", _U)]

    def send_input(*items):
        arr = (INPUT * len(items))(*items)
        if ctypes.windll.user32.SendInput(len(items), arr, ctypes.sizeof(INPUT)) != len(items):
            raise RuntimeError("O Windows bloqueou a entrada (janela de administrador ou tela bloqueada?)")

    def mouse_ev(flags, data=0):
        return INPUT(type=0, mi=MOUSEINPUT(0, 0, data & 0xFFFFFFFF, flags, 0, 0))

    def key_ev(vk=0, scan=0, flags=0):
        return INPUT(type=1, ki=KEYBDINPUT(vk, scan, flags, 0, 0))

VK = {"ctrl": 0x11, "alt": 0x12, "shift": 0x10, "win": 0x5B, "enter": 0x0D, "tab": 0x09, "esc": 0x1B, "space": 0x20,
      "backspace": 0x08, "delete": 0x2E, "home": 0x24, "end": 0x23, "pageup": 0x21, "pagedown": 0x22,
      "left": 0x25, "up": 0x26, "right": 0x27, "down": 0x28}
VK.update({"f%d" % i: 0x6F + i for i in range(1, 13)})
EXTENDED = {"win", "delete", "home", "end", "pageup", "pagedown", "left", "up", "right", "down"}
XKEYS = {"win": "super", "enter": "Return", "tab": "Tab", "esc": "Escape", "backspace": "BackSpace", "delete": "Delete",
         "home": "Home", "end": "End", "pageup": "Prior", "pagedown": "Next", "left": "Left", "up": "Up",
         "right": "Right", "down": "Down"}
XKEYS.update({"f%d" % i: "F%d" % i for i in range(1, 13)})


def xdo(*args):
    if sys.platform == "darwin":
        raise RuntimeError("Mouse e teclado ainda não funcionam no macOS. Use run_command.")
    subprocess.run([need("xdotool")] + [str(a) for a in args], check=True, timeout=60)


def t_click(a):
    x, y = round(float(a["x"]) * SCALE), round(float(a["y"]) * SCALE)
    button, times = a.get("button") or "left", 2 if a.get("double") else 1
    if button not in ("left", "right"):
        raise RuntimeError("Botão inválido")
    if WIN:
        ctypes.windll.user32.SetCursorPos(x, y)
        time.sleep(0.05)
        down, up = (0x0002, 0x0004) if button == "left" else (0x0008, 0x0010)
        for _ in range(times):
            send_input(mouse_ev(down), mouse_ev(up))
            time.sleep(0.06)
    else:
        xdo("mousemove", x, y, "click", "--repeat", times, 1 if button == "left" else 3)
    return {"text": "Clique em (%s, %s)" % (a["x"], a["y"])}


def t_scroll(a):
    n = max(-30, min(int(a["amount"]), 30))
    if WIN:
        send_input(mouse_ev(0x0800, -120 * n))
    elif n:
        xdo("click", "--repeat", abs(n), 5 if n > 0 else 4)
    return {"text": "Rolagem: %d" % n}


def t_type_text(a):
    text = str(a["text"])
    if WIN:
        for ch in text.replace("\r\n", "\n"):
            if ch in "\n\t":
                vk = 0x0D if ch == "\n" else 0x09
                send_input(key_ev(vk), key_ev(vk, flags=2))
            else:
                raw = ch.encode("utf-16-le")
                for i in range(0, len(raw), 2):
                    u = int.from_bytes(raw[i:i + 2], "little")
                    send_input(key_ev(scan=u, flags=4), key_ev(scan=u, flags=6))
            time.sleep(0.005)
    else:
        xdo("type", "--delay", 8, "--", text)
    return {"text": "Digitado (%d caracteres)" % len(text)}


def t_press_keys(a):
    keys = [k.strip().lower() for k in str(a["keys"]).split("+") if k.strip()]
    for k in keys:
        if k not in VK and not (len(k) == 1 and k.isascii() and k.isalnum()):
            raise RuntimeError("Tecla desconhecida: " + k)
    if not keys:
        raise RuntimeError("Nenhuma tecla")
    if WIN:
        evs = [(VK.get(k) or ord(k.upper()), 1 if k in EXTENDED else 0) for k in keys]
        send_input(*([key_ev(v, flags=f) for v, f in evs] + [key_ev(v, flags=f | 2) for v, f in reversed(evs)]))
    else:
        xdo("key", "+".join(XKEYS.get(k, k) for k in keys))
    return {"text": "Teclas: " + "+".join(keys)}


TOOLS = {n[2:]: f for n, f in list(globals().items()) if n.startswith("t_") and callable(f)}


# ---------- servidor ----------
def allowed_ip(addr):
    ip = ipaddress.ip_address(addr.split("%")[0])
    # 100.64/10 é a faixa do Tailscale, para quem quiser usar fora de casa
    return ip.is_loopback or ip.is_private or ip.is_link_local or ip in ipaddress.ip_network("100.64.0.0/10")


class Handler(BaseHTTPRequestHandler):
    server_version = "DivinePC"
    sys_version = ""
    timeout = 30
    code = ""

    def log_message(self, *_):
        pass

    def out(self, status, body, nonce=None):
        data = body.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        if nonce:
            self.send_header("X-Divine-Sig", sign(self.code, nonce + "\nR\n" + body))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if not allowed_ip(self.client_address[0]):
            return self.out(403, "rede local apenas")
        if self.path != "/nonce":
            return self.out(404, "")
        n = new_nonce()
        return self.out(200, n) if n else self.out(429, "muitos pedidos")

    def do_POST(self):
        if not allowed_ip(self.client_address[0]):
            return self.out(403, "rede local apenas")
        try:
            size = int(self.headers.get("Content-Length", ""))
        except ValueError:
            return self.out(411, "")
        if self.path != "/tool" or not 0 <= size <= MAX_BODY:
            return self.out(400, "")
        try:
            body = self.rfile.read(size).decode("utf-8")
        except UnicodeDecodeError:
            return self.out(400, "")
        nonce = self.headers.get("X-Divine-Nonce", "")
        sig = self.headers.get("X-Divine-Sig", "")
        good = hmac.compare_digest(sign(self.code, nonce + "\nQ\n" + body).encode(), sig.encode("utf-8", "replace"))
        if not use_nonce(nonce) or not good:
            print("[%s] RECUSADO: código errado, vindo de %s" % (time.strftime("%H:%M:%S"), self.client_address[0]))
            time.sleep(0.5)
            return self.out(401, "")
        try:
            req = json.loads(body)
            name, args = req["name"], req.get("args") or {}
            shown = json.dumps(args, ensure_ascii=False)
            print("[%s] %s %s" % (time.strftime("%H:%M:%S"), name, shown if len(shown) < 300 else shown[:300] + "..."), flush=True)
            if name not in TOOLS:
                raise RuntimeError("Ferramenta desconhecida: %s" % name)
            with LOCK:
                result = TOOLS[name](args)
        except Exception as e:  # o erro volta para a IA, o agente continua de pé
            msg = "falta o parâmetro %s" % e if isinstance(e, KeyError) else str(e) or type(e).__name__
            result = {"error": msg}
            print("           erro: " + msg[:300], flush=True)
        self.out(200, json.dumps(result, ensure_ascii=False), nonce)


class Server(ThreadingHTTPServer):
    daemon_threads = True
    # No Windows, reuso de endereço deixaria outro programa dividir a porta.
    allow_reuse_address = not WIN


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("192.0.2.1", 9))  # UDP: não envia nada, só descobre a interface
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def main():
    for stream in (sys.stdout, sys.stderr):
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    if WIN:
        ctypes.windll.user32.SetProcessDPIAware()
    Handler.code = load_code("--novo-codigo" in sys.argv)
    try:
        server = Server(("0.0.0.0", PORT), Handler)
    except OSError as e:
        sys.exit("Não consegui abrir a porta %d (o agente já está aberto?): %s" % (PORT, e))
    code = "-".join(Handler.code[i:i + 4] for i in range(0, 16, 4))
    print("=" * 56)
    print("  DIVINE AI - PC conectado")
    print("  No app: Configurações > Meu PC")
    print("    Endereço: %s:%d" % (lan_ip(), PORT))
    print("    Código:   %s" % code)
    print("=" * 56)
    print("Quem tiver este código controla este PC. Não mostre em print ou live.")
    print("Feche esta janela para desligar o acesso. Ações da IA:\n", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nAcesso desligado.")


if __name__ == "__main__":
    main()
