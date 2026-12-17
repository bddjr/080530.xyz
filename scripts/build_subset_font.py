"""Build the main HarmonyOS Sans SC WOFF2 subset from the original TTF and chars.txt."""
import argparse
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SOURCE = Path(r'D:\Desktop\fonts\HarmonyOS Sans\HarmonyOS_Sans_SC\HarmonyOS_Sans_SC_Regular.ttf')
DEFAULT_CHARS = ROOT / 'fonts' / 'chars.txt'
DEFAULT_OUTPUT = ROOT / 'website' / 'fonts' / 'HarmonyOS_Sans_SC_Regular-subset.woff2'
SS01_LAYOUT_FEATURES = ('calt', 'kern', 'ss01')


def build(source, chars, output):
    options = subset.Options()
    options.layout_features = ['*']
    options.name_IDs = ['*']
    options.name_legacy = True
    options.name_languages = ['*']
    text = chars.read_text(encoding='utf-8').replace('\r', '').replace('\n', '')
    font = TTFont(str(source), recalcTimestamp=False)
    options.layout_features = list(SS01_LAYOUT_FEATURES)
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(text=text)
    subsetter.subset(font)
    font.flavor = 'woff2'
    output.parent.mkdir(parents=True, exist_ok=True)
    font.save(str(output))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--source', type=Path, default=DEFAULT_SOURCE, help='original HarmonyOS Sans SC TTF')
    parser.add_argument('--chars', type=Path, default=DEFAULT_CHARS, help='text file listing needed characters')
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT, help='output WOFF2 file')
    args = parser.parse_args()
    build(args.source, args.chars, args.output)
