"""Verify main and derived IE font coverage, ss01 features, and clock digits."""
from base64 import b64decode
from io import BytesIO
from pathlib import Path
import re
import struct

from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent


def check(condition, message):
    if not condition:
        raise SystemExit(message)


def from_eot(path):
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 4)[0]
    return TTFont(BytesIO(data[-size:]))


def main():
    chars = (ROOT / 'fonts' / 'chars.txt').read_text(encoding='utf-8').replace('\r', '').replace('\n', '')
    required = set(map(ord, chars))
    main_font = TTFont(ROOT / 'website' / 'fonts' / 'HarmonyOS_Sans_SC_Regular-subset.woff2')
    missing = required - set(main_font.getBestCmap())
    check(not missing, 'Main font is missing characters: ' + ' '.join(map(chr, sorted(missing))))
    features = [record.FeatureTag for record in main_font['GSUB'].table.FeatureList.FeatureRecord]
    check('ss01' in features, 'Main font is missing the ss01 feature')

    fonts_dir = ROOT / 'website' / 'ie' / 'fonts'
    css_dir = ROOT / 'website' / 'ie' / 'css'
    woff_css = (css_dir / 'fonts-woff.css').read_text(encoding='utf-8')
    embedded = re.findall(r"url\(data:font/woff;base64,([A-Za-z0-9+/=]+)\) format\('woff'\)", woff_css)
    check(len(embedded) == 2, 'fonts-woff.css must contain two embedded WOFF fonts')
    woff_fonts = [TTFont(BytesIO(b64decode(data))) for data in embedded]
    harmony = [woff_fonts[0], from_eot(fonts_dir / 'harmony.eot')]
    for font in harmony:
        missing = required - set(font.getBestCmap())
        check(not missing, 'IE body font is missing characters: ' + ' '.join(map(chr, sorted(missing))))
        features = [record.FeatureTag for record in font['GSUB'].table.FeatureList.FeatureRecord]
        check('ss01' in features, 'IE body font is missing the ss01 feature')

    expected_digits = set(range(ord('0'), ord('9') + 1))
    clock = [woff_fonts[1], from_eot(fonts_dir / 'countdown.eot')]
    for font in clock:
        check(set(font.getBestCmap()) == expected_digits, 'IE clock font must contain only 0-9')

    check(not list(fonts_dir.glob('*.woff')), 'standalone WOFF files should not be kept; WOFF is embedded in fonts-woff.css')
    head = (ROOT / 'website' / 'ie' / 'index.html').read_text(encoding='utf-8').split('</head>', 1)[0]
    legacy = '\n'.join(re.findall(r'<!--\[if lt IE 9\]>(.*?)<!\[endif\]-->', head, re.S))
    faces = re.findall(r'@font-face\s*\{([^}]*)\}', legacy)
    for family, filename in [('HarmonyOS Sans SC', 'harmony.eot'), ('HarmonyOS Clock Digits', 'countdown.eot')]:
        check(any(f"'{family}'" in face and f"url('fonts/{filename}')" in face for face in faces),
              f'IE < 9 must declare {family} using fonts/{filename} in the document head')
    print('Fonts OK: main and IE body cover %d characters; ss01, IE clock digits and inline WOFF CSS verified.' % len(required))


if __name__ == '__main__':
    main()
