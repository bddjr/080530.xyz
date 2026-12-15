"""Verify main and derived IE font coverage, ss01 features, and clock digits."""
from io import BytesIO
from pathlib import Path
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
    harmony = [TTFont(fonts_dir / 'harmony.woff'), from_eot(fonts_dir / 'harmony.eot')]
    for font in harmony:
        missing = required - set(font.getBestCmap())
        check(not missing, 'IE body font is missing characters: ' + ' '.join(map(chr, sorted(missing))))
        features = [record.FeatureTag for record in font['GSUB'].table.FeatureList.FeatureRecord]
        check('ss01' in features, 'IE body font is missing the ss01 feature')

    expected_digits = set(range(ord('0'), ord('9') + 1))
    clock = [TTFont(fonts_dir / 'countdown.woff'), from_eot(fonts_dir / 'countdown.eot')]
    for font in clock:
        check(set(font.getBestCmap()) == expected_digits, 'IE clock font must contain only 0-9')
    print('Fonts OK: main and IE body cover %d characters; ss01 and IE clock digits verified.' % len(required))


if __name__ == '__main__':
    main()
