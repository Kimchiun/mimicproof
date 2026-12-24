"""Makes the small Korean font: only the letters that words/ko.js and the menu use.
Usage: python site/tools/letters.py <PretendardVariable.ttf>   (needs: pip install fonttools brotli)
Run it again after changing words/ko.js. Letters that are missing still show, in the reader's own system font."""
import pathlib, re, sys
from fontTools import subset
from fontTools.ttLib import TTFont

site = pathlib.Path(__file__).parent.parent
letters = ''.join(sorted(set(re.findall('[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]', (site / 'words/ko.js').read_text('utf8') + '한국어'))))
font = TTFont(sys.argv[1])
options = subset.Options(layout_features=['kern', 'palt'], name_IDs=[0, 1, 2, 4, 6, 13, 14], hinting=False)
cut = subset.Subsetter(options)
cut.populate(text=letters)
cut.subset(font)
# The license reserves the name Pretendard for the original, so the cut version is called something else.
for n in font['name'].names:
    if n.nameID in (1, 4, 6):
        n.string = 'MimicProofKorean'
font.flavor = 'woff2'
out = site / 'fonts/mimicproof-korean-wght-normal.woff2'
font.save(out)
(site / 'fonts/korean-letters.txt').write_text(letters, 'utf8', newline='\n')
print(len(letters), 'letters,', out.stat().st_size, 'bytes')
