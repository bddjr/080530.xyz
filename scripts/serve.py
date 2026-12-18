"""Serve website/ locally with the project's Cloudflare Pages cache rules."""
import argparse
from fnmatch import fnmatchcase
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlsplit


WEBSITE = Path(__file__).resolve().parent.parent / 'website'
HEADERS = WEBSITE / '_headers'


def cache_control(path):
    values = []
    matches = False
    for line in HEADERS.read_text(encoding='utf-8-sig').splitlines():
        rule = line.strip()
        if not rule or rule.startswith('#'):
            continue
        if not line[0].isspace():
            matches = fnmatchcase(path, rule)
        elif matches:
            if rule.lower() == '! cache-control':
                values.clear()
            else:
                name, separator, value = rule.partition(':')
                if separator and name.lower() == 'cache-control':
                    values.append(value.strip())
    return ', '.join(values)


class PreviewHandler(SimpleHTTPRequestHandler):
    def send_head(self):
        target = Path(self.translate_path(self.path))
        if target == HEADERS:
            self.send_error(404)
            return None
        self.html = target.is_dir() or target.suffix.lower() in ('.html', '.htm')
        if self.html:
            del self.headers['If-Modified-Since']
            del self.headers['If-None-Match']
        return super().send_head()

    def send_header(self, keyword, value):
        if getattr(self, 'html', False) and keyword.lower() in ('etag', 'last-modified'):
            return
        super().send_header(keyword, value)

    def end_headers(self):
        policy = cache_control(unquote(urlsplit(self.path).path))
        if policy:
            self.send_header('Cache-Control', policy)
        super().end_headers()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('port', nargs='?', type=int, default=8000)
    args = parser.parse_args()
    handler = partial(PreviewHandler, directory=str(WEBSITE))
    with ThreadingHTTPServer(('', args.port), handler) as server:
        print(f'Serving {WEBSITE} at http://127.0.0.1:{server.server_port}/', flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
