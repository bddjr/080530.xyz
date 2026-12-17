"""Build the IE fonts and inline-WOFF stylesheet from the current WOFF2 subset."""
from base64 import b64encode
from io import BytesIO
from pathlib import Path
import struct

from fontTools import subset
from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOURCE = ROOT / 'website' / 'fonts' / 'HarmonyOS_Sans_SC_Regular-subset.woff2'
OUTPUT = ROOT / 'website' / 'ie' / 'fonts'
WOFF_CSS = ROOT / 'website' / 'ie' / 'css' / 'fonts-woff.css'
IE_FAMILIES = ('HarmonyOS Sans SC', 'HarmonyOS Clock Digits')


def eot(ttf):
    # Uncompressed EOT 2.1, https://www.w3.org/submissions/EOT/#Version21
    font = TTFont(BytesIO(ttf))
    os2 = font['OS/2']
    if os2.fsType & 0x302:
        raise ValueError('Font does not permit embedding subset outlines')
    header = bytearray(struct.pack('<4I10sBBIHH', 0, len(ttf), 0x20001, 0,
        font.getTableData('OS/2')[32:42], 1, os2.fsSelection & 1,
        os2.usWeightClass, os2.fsType, 0x504c))
    header.extend(struct.pack('<7I16x', os2.ulUnicodeRange1, os2.ulUnicodeRange2,
        os2.ulUnicodeRange3, os2.ulUnicodeRange4, os2.ulCodePageRange1,
        os2.ulCodePageRange2, font['head'].checkSumAdjustment))
    for name_id in (1, 2, 5, 4):
        name = font['name'].getDebugName(name_id).encode('utf-16le')
        header.extend(struct.pack('<HH', 0, len(name)) + name)
    header.extend(struct.pack('<HH', 0, 0))
    struct.pack_into('<I', header, 0, len(header)+len(ttf))
    return header + ttf


def font_face(family, data):
    encoded = b64encode(data).decode('ascii')
    return (
        "@font-face {\n"
        "  font-family: '%s';\n"
        "  font-style: normal;\n"
        "  font-weight: 400;\n"
        "  font-display: swap;\n"
        "  src: url(data:font/woff;base64,%s) format('woff');\n"
        "}\n" % (family, encoded)
    )


def write_woff_css(harmony_woff, countdown_woff):
    parts = ['/* Compatibility page: legacy body WOFF (no ss01) plus a mapped clock-digit WOFF. */']
    for family, data in zip(IE_FAMILIES, (harmony_woff, countdown_woff)):
        parts.append(font_face(family, data))
    WOFF_CSS.parent.mkdir(parents=True, exist_ok=True)
    WOFF_CSS.write_text('\n'.join(parts), encoding='utf-8', newline='\n')


def strip_ss01(font):
    """Remove the ss01 feature and its alternate-only glyphs from a copy of the subset."""
    tags = [record.FeatureTag for record in font['GSUB'].table.FeatureList.FeatureRecord]
    options = subset.Options()
    options.layout_features = [tag for tag in tags if tag != 'ss01']
    options.layout_closure = False
    options.name_IDs = ['*']
    options.name_legacy = True
    options.name_languages = ['*']
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=list(font.getBestCmap()))
    subsetter.subset(font)


def make_harmony_font():
    f = TTFont(SOURCE, recalcTimestamp=False)
    strip_ss01(f)
    f.flavor = None
    data = BytesIO()
    f.save(data)
    embedded = eot(data.getvalue())
    f.flavor = 'woff'
    woff = BytesIO()
    f.save(woff)
    return embedded, woff.getvalue()


if __name__ == '__main__':
    embedded, harmony_woff = make_harmony_font()
    OUTPUT.mkdir(parents=True,exist_ok=True)
    (OUTPUT/'harmony.eot').write_bytes(embedded)
    from build_countdown_font import make_countdown_font
    _, countdown_woff = make_countdown_font()
    write_woff_css(harmony_woff, countdown_woff)
