"""Verify changes against the approved baseline without sending any network requests."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse, unquote
import json, re, subprocess

ROOT = Path(__file__).resolve().parents[1]
BASE = 'c71043fba39708a6422ffad7e3a95e9f7d3c7267'
def baseline(file): return subprocess.check_output(['git','show',f'{BASE}:{file}'],cwd=ROOT).decode('utf-8')

class HTML(HTMLParser):
    def __init__(self,text):
        super().__init__(convert_charrefs=True)
        self.ids=[]; self.links=[]; self.scripts=[]; self.capture=None; self.script=''; self.forms=[]; self.form=None; self.schema=[]; self.canonical=[]; self.seo=[]
        self.feed(text)
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a: self.ids.append(a['id'])
        if tag in ('a','link','script','img'):
            key='href' if tag in ('a','link') else 'src'
            if key in a: self.links.append(a[key])
        if tag=='link' and a.get('rel')=='canonical': self.canonical.append(a['href'])
        if tag=='meta' and a.get('name') in ('description','robots'): self.seo.append(a)
        if tag=='script': self.capture=a; self.script=''
        if tag=='form': self.form={'attrs':a,'controls':[]}
        if self.form is not None and tag in ('input','textarea','select','button'):
            self.form['controls'].append((tag,{k:v for k,v in a.items() if k not in ('placeholder','aria-describedby')}))
    def handle_data(self,data):
        if self.capture is not None: self.script+=data
    def handle_endtag(self,tag):
        if tag=='script' and self.capture is not None:
            if self.capture.get('type')=='application/ld+json': self.schema.append(json.loads(self.script))
            else: self.scripts.append((self.capture,self.script))
            self.capture=None
        if tag=='form':
            self.forms.append(self.form); self.form=None

def broken(file,doc,read):
    bad=[]
    for link in doc.links:
        p=urlparse(link)
        if p.scheme or p.netloc: continue
        part=unquote(p.path)
        target=(ROOT/part.lstrip('/')) if part.startswith('/') else (ROOT/file).parent/part
        if not part: target=ROOT/file
        target=target.resolve()
        if not target.is_relative_to(ROOT): bad.append(link); continue
        if target.is_dir(): target=target/'index.html'
        if not target.is_file(): bad.append(link); continue
        if p.fragment and target.suffix=='.html':
            if unquote(p.fragment) not in HTML(read(target.relative_to(ROOT).as_posix())).ids: bad.append(link)
    return set(bad)

changed=subprocess.check_output(['git','diff','--name-only',BASE],cwd=ROOT).decode().splitlines()
html_files=[f for f in changed if f.endswith('.html')]
report=[]
# These two landing pages deliberately replace an expired offer and a missing URL.
offer = '/ksiegowosc-spolka-z-oo.html'
destination = offer + '#kalkulator-wyceny'
for file in ('promocja-ksiegowosc.html', 'promocja-ksiegowosc-30.html'):
    text = (ROOT/file).read_text(encoding='utf-8')
    redirect = HTML(text)
    assert redirect.canonical == ['https://pracowniarachunkowosci.pl' + offer], file
    assert redirect.links == redirect.canonical + [destination], file
    assert f'<meta http-equiv="refresh" content="0;url={destination}">' in text, file
    assert len(redirect.scripts) == 1 and not redirect.forms and not redirect.schema, file
    script = redirect.scripts[0][1]
    assert f"new URL('{destination}', location.origin)" in script and 'location.replace(target.href)' in script, file
    assert not re.search(r'gtag|googletagmanager|dataLayer|30\s*%', text, re.I), file
    assert not broken(file, redirect, lambda p: (ROOT/p).read_text(encoding='utf-8')), file
    report.append({'file':file, 'redirect':destination, 'newBrokenLinks':0})
    if file in html_files:
        html_files.remove(file)
for file in html_files:
    old=baseline(file); new=(ROOT/file).read_text(encoding='utf-8')
    before=HTML(old); after=HTML(new)
    assert before.canonical==after.canonical,file+' canonical changed'
    assert before.seo==after.seo,file+' SEO meta changed'
    for tag in ['title','h1']:
        assert re.findall(fr'<{tag}[^>]*>.*?</{tag}>',old,re.S)==re.findall(fr'<{tag}[^>]*>.*?</{tag}>',new,re.S),file+tag
    assert len(after.ids)==len(set(after.ids)),file+' duplicate IDs'
    assert after.scripts==before.scripts,file+' existing executable scripts changed'
    assert after.schema==before.schema,file+' JSON-LD changed'
    assert [f for f in after.forms if f['attrs'].get('id')!='quote-form']==[f for f in before.forms if f['attrs'].get('id')!='quote-form'],file+' contact form contract changed'
    assert [x for x in before.links if 'bookings.cloud.microsoft' in x]==[x for x in after.links if 'bookings.cloud.microsoft' in x],file+' Bookings changed'
    previous_bad=broken(file,before,baseline)
    current_bad=broken(file,after,lambda p:(ROOT/p).read_text(encoding='utf-8'))
    assert not current_bad-previous_bad,(file,current_bad-previous_bad)
    # FAQ additions must be visible to readers as well as schema crawlers.
    old_answers=[]
    for schema in before.schema:
        nodes=schema.get('@graph',[schema]) if isinstance(schema,dict) else schema
        for node in nodes:
            if node.get('@type')=='FAQPage': old_answers.extend(item['acceptedAnswer']['text'] for item in node['mainEntity'])
    for schema in after.schema:
        nodes=schema.get('@graph',[schema]) if isinstance(schema,dict) else schema
        for node in nodes:
            if node.get('@type')=='FAQPage':
                for item in node['mainEntity']:
                    answer=item['acceptedAnswer']['text']
                    if answer not in old_answers:
                        assert answer in re.sub(r'<script.*?</script>','',new,flags=re.S), (file,'FAQ body mismatch',answer)
    report.append({'file':file,'jsonLd':'valid','seo':'unchanged','integrations':'unchanged','newBrokenLinks':0,'existingBrokenLinks':sorted(current_bad)})

for file in ['assets/js/contact-form.js','assets/js/main.js','index.html','oferta.html','ksiegowosc-ecommerce.html','ksiegowosc-cit-estonski-online.html','sitemap.xml','robots.txt','CNAME']:
    assert (ROOT/file).read_text(encoding='utf-8').replace('\r\n','\n')==baseline(file).replace('\r\n','\n'), file+' changed'
for file in ROOT.rglob('*'):
    if '.git' in file.parts or 'docs' in file.parts or file.suffix not in ('.html','.mjs','.js','.txt','.css'): continue
    text=file.read_text(encoding='utf-8')
    assert not re.search(r'0[,.](?:90|80|75)\s*(?:zł|PLN)',text),str(file)+' internal rate leak'
    assert '11 zł za przelew' not in text,str(file)+' unapproved transfer rate'
assert '75 zł netto miesięcznie za osobę objętą obsługą' in (ROOT/'oferta.html').read_text(encoding='utf-8')
assert '75 zł netto miesięcznie za osobę objętą rozliczeniem' in (ROOT/'oferta.html').read_text(encoding='utf-8')
assert not any(f.startswith('kalkulator/') for f in changed),'tax calculator changed'
css_file='assets/css/quote-calculator.css'
old_ecommerce=re.findall(r'\.ecommerce-brief[^{}]*\{[^}]*\}',baseline(css_file))
new_ecommerce=re.findall(r'\.ecommerce-brief[^{}]*\{[^}]*\}',(ROOT/css_file).read_text(encoding='utf-8'))
assert old_ecommerce==new_ecommerce,'shared ecommerce styles changed'
html=(ROOT/'ksiegowosc-spolka-z-oo.html').read_text(encoding='utf-8')
widget=html.split('<section class="sec sec-soft" aria-labelledby="quote-title"')[1].split('</section>')[0]
assert all(marker not in widget for marker in ['data-step','data-next','data-back','data-progress'])
assert widget.count('data-handoff')==1
section_pattern=r'<section class="sec sec-soft" aria-labelledby="quote-title".*?</section>'
assert re.sub(section_pattern,'',html,flags=re.S)==re.sub(section_pattern,'',baseline('ksiegowosc-spolka-z-oo.html'),flags=re.S),'page outside calculator changed'
assert all(marker not in widget for marker in ['data-sliders','data-tax-options','data-packages','data-conversions','data-mobile-total'])
assert 'data-fields' in widget and 'data-annual-notice' in widget
assert widget.count('data-value="total"')==1
old_promo=re.search(r'<aside class="quote-ecommerce-promo".*?</aside>',baseline('ksiegowosc-spolka-z-oo.html'),re.S).group()
assert old_promo in html,'ecommerce promo changed'
assert re.findall(r'\.quote-ecommerce[^{}]*\{[^}]*\}',baseline(css_file))==re.findall(r'\.quote-ecommerce[^{}]*\{[^}]*\}',(ROOT/css_file).read_text(encoding='utf-8')),'ecommerce promo styles changed'
print(json.dumps({'baseline':BASE,'files':report,'protectedFiles':'unchanged','internalRates':'absent'},ensure_ascii=False,indent=2))
