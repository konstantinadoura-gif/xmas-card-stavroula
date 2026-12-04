# Renders the card frame-by-frame in headless Chrome and encodes a 1080x1920 30 fps MP4 with the soundtrack.
#   python tools/export_video.py                -> xmas-card-stavroula.mp4
#   python tools/export_video.py --stills 3 9.5 -> PNG stills (for checking), plus a contact sheet
import sys, os, base64, threading, subprocess, functools, io
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from playwright.sync_api import sync_playwright
import imageio_ffmpeg

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
FPS, DUR = 30, 45.0

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

def serve():
    srv = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv

def main():
    stills = None
    if '--stills' in sys.argv:
        stills = [float(x) for x in sys.argv[sys.argv.index('--stills') + 1:]]
    srv = serve(); url = f'http://127.0.0.1:{srv.server_address[1]}/index.html?render=1'
    with sync_playwright() as p:
        br = p.chromium.launch(channel='chrome', headless=True)
        pg = br.new_page(viewport={'width': 540, 'height': 960})
        pg.goto(url); pg.wait_for_function('window.cardReady !== undefined'); pg.evaluate('window.cardReady')
        grab = '''async t => { await window.renderAt(t); return document.getElementById('stage').toDataURL(arguments[1] || 'image/png'); }'''
        def frame(t, fmt='image/png'):
            pg.evaluate('t => window.renderAt(t)', t)
            return base64.b64decode(pg.evaluate(f"document.getElementById('stage').toDataURL('{fmt}', 0.96)").split(',')[1])
        if stills:
            from PIL import Image
            out = os.path.join(ROOT, 'tools', 'stills'); os.makedirs(out, exist_ok=True)
            ims = []
            for t in stills:
                b = frame(t); fn = os.path.join(out, f'{t:05.2f}.png'); open(fn, 'wb').write(b)
                ims.append(Image.open(io.BytesIO(b)).convert('RGB').resize((360, 640)))
            cols = min(4, len(ims)); rows = (len(ims) + cols - 1) // cols
            sheet = Image.new('RGB', (cols * 360, rows * 640))
            for i, im in enumerate(ims): sheet.paste(im, ((i % cols) * 360, (i // cols) * 640))
            sheet.save(os.path.join(out, 'sheet.jpg'), quality=88); print('stills ->', out)
        else:
            mp4 = os.path.join(ROOT, 'xmas-card-stavroula.mp4')
            cmd = [imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', str(FPS), '-c:v', 'mjpeg', '-i', '-',
                   '-i', os.path.join(ROOT, 'audio', 'music.wav'), '-map', '0:v', '-map', '1:a',
                   '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-color_range', 'tv', '-profile:v', 'high', '-r', str(FPS),
                   '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', mp4]
            ff = subprocess.Popen(cmd, stdin=subprocess.PIPE)
            n = int(DUR * FPS)
            for i in range(n):
                ff.stdin.write(frame(i / FPS, 'image/jpeg'))
                if i % 150 == 0: print(f'frame {i}/{n}', flush=True)
            ff.stdin.close(); ff.wait(); print('video ->', mp4)
        br.close()
    srv.shutdown()

if __name__ == '__main__':
    main()
