"""Verify main and derived IE font coverage, ss01 features, and clock digits."""
from base64 import b64decode
from io import BytesIO
from pathlib import Path
import re
import struct

from fontTools.ttLib import TTFont

from build_subset_font import SS01_LAYOUT_FEATURES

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
    check(len(embedded) == 2, 'fonts-woff.css must contain the body and clock-digit WOFF fonts')
    compat_fonts = [TTFont(BytesIO(b64decode(data))) for data in embedded]
    layout_tags = set()
    for table_tag in ('GSUB', 'GPOS'):
        if table_tag in main_font:
            layout_tags.update(record.FeatureTag for record in main_font[table_tag].table.FeatureList.FeatureRecord)
    check(layout_tags <= set(SS01_LAYOUT_FEATURES),
          'Modern body font contains unused OpenType features: ' +
          ' '.join(sorted(layout_tags - set(SS01_LAYOUT_FEATURES))))

    compat_body = compat_fonts[0]
    harmony_eot = from_eot(fonts_dir / 'harmony.eot')
    for font in [compat_body, harmony_eot]:
        missing = required - set(font.getBestCmap())
        check(not missing, 'Compatibility body font is missing characters: ' + ' '.join(map(chr, sorted(missing))))
        features = [record.FeatureTag for record in font['GSUB'].table.FeatureList.FeatureRecord]
        check('ss01' not in features, 'Compatibility body font must not include the ss01 feature')
        check(len(font.getGlyphOrder()) == len(font.getBestCmap()) + 1,
              'Compatibility body font must not include alternate-only glyphs')

    expected_digits = set(range(ord('0'), ord('9') + 1))
    clock = [compat_fonts[1], from_eot(fonts_dir / 'countdown.eot')]
    for font in clock:
        check(set(font.getBestCmap()) == expected_digits, 'IE clock font must contain only 0-9')

    check(not list(fonts_dir.glob('*.woff')), 'standalone WOFF files should not be kept; WOFF is embedded in generated CSS')
    head = (ROOT / 'website' / 'ie' / 'index.html').read_text(encoding='utf-8').split('</head>', 1)[0]
    check('<!--[if gte IE 9]><!--><link rel="stylesheet" href="css/fonts-woff.css"><!--<![endif]-->' in head,
          'fonts-woff.css must be loaded by IE 9+ and modern browsers')
    check('fonts-ss01.css' not in head, 'compatibility page must not load a separate fonts-ss01.css')
    legacy = '\n'.join(re.findall(r'<!--\[if lt IE 9\]>(.*?)<!\[endif\]-->', head, re.S))
    faces = re.findall(r'@font-face\s*\{([^}]*)\}', legacy)
    for family, filename in [('HarmonyOS Sans SC', 'harmony.eot'), ('HarmonyOS Clock Digits', 'countdown.eot')]:
        check(any(f"'{family}'" in face and f"url('fonts/{filename}')" in face for face in faces),
              f'IE < 9 must declare {family} using fonts/{filename} in the document head')
    legacy_css = (css_dir / 'legacy.css').read_text(encoding='utf-8')
    style_css = (css_dir / 'style.css').read_text(encoding='utf-8')
    compat_css = {path.name: path.read_text(encoding='utf-8') for path in css_dir.glob('*.css')}
    check("font-family: 'HarmonyOS Clock Digits'" in legacy_css,
          'IE 6-9 legacy layout must use the separate clock-digit font')
    check('"HarmonyOS Clock Digits"' in style_css, 'Compatibility IE 10+ style must use the separate clock-digit font')
    check('ss01' not in style_css and 'ss01' not in legacy_css,
          'Compatibility CSS must not depend on ss01')
    for name, css in compat_css.items():
        check('font-feature-settings' not in css, f'{name} must not use font-feature-settings')
        for declaration in re.findall(r'(?:font-family|font)\s*:\s*([^;}]+)', css):
            if 'HarmonyOS' in declaration:
                check(',' not in declaration, f'{name} must not add fallbacks to bundled fonts: {declaration.strip()}')
    modern_css = (ROOT / 'website' / 'css' / 'style.css').read_text(encoding='utf-8')
    for declaration in re.findall(r'(?:font-family|font)\s*:\s*([^;}]+)', modern_css):
        if 'HarmonyOS' in declaration:
            check(',' not in declaration,
                  'Modern page must not add fallbacks to its bundled font: ' + declaration.strip())
    check('font-feature-settings: "ss01" 1' in modern_css,
          'Modern page must enable ss01 through font-feature-settings')
    print('Fonts OK: trimmed modern WOFF2 and unified compatibility WOFF/EOT fonts verified.')


if __name__ == '__main__':
    main()
