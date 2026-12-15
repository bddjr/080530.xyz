"""Build the two IE formats from the project's current WOFF2 subset (fontTools, brotli)."""
from io import BytesIO
from pathlib import Path
import struct

from fontTools.ttLib import TTFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOURCE = ROOT / 'website' / 'fonts' / 'HarmonyOS_Sans_SC_Regular-subset.woff2'
OUTPUT = ROOT / 'website' / 'ie' / 'fonts'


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


if __name__ == '__main__':
    f = TTFont(SOURCE, recalcTimestamp=False)
    f.flavor = None
    data = BytesIO()
    f.save(data)
    OUTPUT.mkdir(parents=True,exist_ok=True)
    (OUTPUT/'harmony.eot').write_bytes(eot(data.getvalue()))
    f.flavor = 'woff'
    f.save(OUTPUT/'harmony.woff')
