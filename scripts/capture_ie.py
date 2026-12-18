"""Capture the compatibility page with Windows IE 11: python scripts/capture_ie.py 5 output.png"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread


HERE = Path(__file__).resolve().parent
IE = HERE.parent / 'website' / 'ie'


class Preview(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def do_GET(self):
        if self.path not in self.server.overrides:
            return super().do_GET()
        content = self.server.overrides[self.path]
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(self.path) + '; charset=utf-8')
        self.send_header('Content-Length', str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def log_message(self, *args):
        pass


def preview_files(mode, theme):
    html = (IE / 'index.html').read_text(encoding='utf-8')
    script = (IE / 'js/main.js').read_text(encoding='utf-8')
    if ('IE=edge' not in html or 'var saved = readSettings();' not in script
            or 'function saveSettings() {' not in script):
        raise ValueError('Check the document mode and settings hooks in the IE preview')
    actual_mode = 7 if mode == 6 else mode
    html = html.replace('IE=edge', f'IE={actual_mode}')
    if mode == 6:
        ie_version = 'var ieVersion = document.documentMode || ((ieVersion = /MSIE (\\d+)/.exec(navigator.userAgent)) && +ieVersion[1]);'
        if ie_version not in html:
            raise ValueError('Cannot select the IE6 compatibility branch')
        html = html.replace(ie_version, 'var ieVersion = 6;')
    script = script.replace('var saved = readSettings();', f"var saved = '2008/05/30|Asia/Shanghai|{theme}';")
    script = script.replace('function saveSettings() {', 'function saveSettings() { return;')
    return {'/index.html': html.encode(), '/js/main.js': script.encode()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mode', type=int, choices=[5, 6, 7, 8, 9, 10, 11])
    parser.add_argument('output', type=Path)
    parser.add_argument('--width', type=int, default=3840, help='IE content window width in physical pixels')
    parser.add_argument('--height', type=int, default=1399, help='IE content window height in physical pixels')
    parser.add_argument('--theme', choices=['light', 'dark'], default='light')
    parser.add_argument('--calendar', action='store_true', help='Open the date picker and verify month navigation')
    args = parser.parse_args()
    if args.output.suffix.lower() != '.png' or not args.output.parent.is_dir():
        parser.error('Specify a PNG file in an existing directory')
    if not 1 <= args.width <= 8192 or not 1 <= args.height <= 8192:
        parser.error('Width and height must be between 1 and 8192 pixels')
    handler = partial(Preview, directory=str(IE))
    compiler = Path(os.environ['WINDIR']) / 'Microsoft.NET/Framework/v4.0.30319/csc.exe'
    with TemporaryDirectory() as temp, ThreadingHTTPServer(('127.0.0.1', 0), handler) as server:
        capture = Path(temp) / 'CaptureIE.exe'
        subprocess.run([compiler, '/nologo', f'/out:{capture}', HERE / 'CaptureIE.cs'], check=True)
        server.overrides = preview_files(args.mode, args.theme)
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            result = subprocess.run([
                capture, str(server.server_port), str(args.mode), str(args.width), str(args.height), args.output.resolve(),
                *(['--calendar'] if args.calendar else []),
            ])
            if result.returncode:
                raise SystemExit(result.returncode)
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
