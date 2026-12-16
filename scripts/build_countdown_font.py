"""Build IE-only clock-digit fonts from the ss01 alternates of HarmonyOS Sans SC."""
from io import BytesIO
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

from build_fonts import eot, make_harmony_font, write_woff_css

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
SOURCE = ROOT / 'website' / 'fonts' / 'HarmonyOS_Sans_SC_Regular-subset.woff2'
OUTPUT = ROOT / 'website' / 'ie' / 'fonts'


def make_countdown_font():
    font = TTFont(SOURCE, recalcTimestamp=False)
    gsub = font['GSUB'].table
    feature = next(record.Feature for record in gsub.FeatureList.FeatureRecord
                   if record.FeatureTag == 'ss01')
    cmap = font.getBestCmap()
    clock_glyphs = {}
    for digit in '0123456789':
        original = cmap[ord(digit)]
        alternate = original
        for index in feature.LookupListIndex:
            for lookup in gsub.LookupList.Lookup[index].SubTable:
                alternate = lookup.mapping.get(alternate, alternate)
        if alternate == original:
            raise ValueError('Missing ss01 alternate for ' + digit)
        clock_glyphs[ord(digit)] = alternate
    # Make the alternates the ordinary digit glyphs: no font-feature-settings needed.
    for table in font['cmap'].tables:
        if table.isUnicode():
            for codepoint, glyph in clock_glyphs.items():
                if codepoint in table.cmap:
                    table.cmap[codepoint] = glyph
    for tag in ('GSUB', 'GPOS', 'GDEF'):
        if tag in font:
            del font[tag]
    options = subset.Options()
    options.layout_features = []
    options.name_IDs = ['*']
    options.name_legacy = True
    options.name_languages = ['*']
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text='0123456789')
    subsetter.subset(font)
    for platform, encoding, language in ((3, 1, 0x409), (1, 0, 0)):
        font['name'].setName('HarmonyOS Clock Digits', 1, platform, encoding, language)
        font['name'].setName('Regular', 2, platform, encoding, language)
        font['name'].setName('HarmonyOS Clock Digits Regular', 4, platform, encoding, language)
        font['name'].setName('HarmonyOSClockDigits-Regular', 6, platform, encoding, language)

    font.flavor = None
    raw = BytesIO()
    font.save(raw)
    embedded = eot(raw.getvalue())
    font.flavor = 'woff'
    woff = BytesIO()
    font.save(woff)
    return embedded, woff.getvalue()


def build():
    embedded, countdown_woff = make_countdown_font()
    OUTPUT.mkdir(parents=True,exist_ok=True)
    (OUTPUT / 'countdown.eot').write_bytes(embedded)
    _, harmony_woff = make_harmony_font()
    write_woff_css(harmony_woff, countdown_woff)


if __name__ == '__main__':
    build()
