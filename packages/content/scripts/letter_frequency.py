# Betűgyakoriság nyílt helyesírási szótárakból (npm: dictionary-en, dictionary-de, ...).
# Futtatás: DICT_DIR=<mappa> python3 scripts/letter_frequency.py data/scores/frequency.json
# A szótárak nincsenek a repóban; csak a belőlük számolt gyakoriság kerül be.
import sys, json, unicodedata, math, collections
import os
D = os.environ.get('DICT_DIR', 'dicts')  # <D>/<nyelv>/package/index.dic
AZ=[chr(c) for c in range(65,91)]
ALPHA={
 'en':AZ,
 'de':AZ+['Ä','Ö','Ü','ẞ'],
 'fr':AZ, 'it':AZ,
 'es':AZ+['Ñ'],
 'pl':AZ+['Ą','Ć','Ę','Ł','Ń','Ó','Ś','Ź','Ż'],
 'hu':['A','Á','B','C','D','E','É','F','G','H','I','Í','J','K','L','M','N','O','Ó','Ö','Ő','P','Q','R','S','T','U','Ú','Ü','Ű','V','W','X','Y','Z'],
}
def fold(lang,ch):
    u=ch.upper() if ch!='ß' else 'ẞ'
    if u in ALPHA[lang]: return u
    base=unicodedata.normalize('NFD',u)[0]
    return base if base in ALPHA[lang] else None
out={}
for lang in ALPHA:
    cnt=collections.Counter(); n=0
    for i,line in enumerate(open(f'{D}/{lang}/package/index.dic',encoding='utf-8',errors='ignore')):
        if i==0: continue
        w=line.split('/')[0].strip()
        if not w or w[0].isupper() and lang!='de': continue  # tulajdonnevek kihagyása
        for ch in unicodedata.normalize('NFC',w):
            f=fold(lang,ch)
            if f: cnt[f]+=1; n+=1
    freq={c:cnt[c]/n for c in ALPHA[lang]}
    out[lang]=freq
json.dump(out,open(sys.argv[1],'w'),ensure_ascii=False,indent=1)
for lang,fq in out.items():
    print(lang, ' '.join(f'{c}{fq[c]*100:.1f}' for c in sorted(fq,key=fq.get,reverse=True)))
