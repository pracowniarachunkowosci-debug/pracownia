"""Verify changes against the approved baseline without sending any network requests."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse, unquote
import json, re, subprocess

ROOT = Path(__file__).resolve().parents[1]
BASE = 'bf3fe53b34ab69593a3ec6f6f03e40fbe5fa4993'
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

# Derive expected scripts from the immutable baseline, removing only the old
# consent block. Keep all other handlers and the whole e-commerce page protected.
def with_shared_consent(file, html):
    start = "      var key='cookieConsent'," if file=='ksiegowosc-ecommerce.html' else "\n      var consentKey = 'cookieConsent';"
    i = html.index(start)
    j = html.index('\n    });\n  </script>', i)
    tag = '  <script defer src="/assets/js/cookie-settings.js" data-meta></script>\n'
    return (html[:i] + html[j+1:]).replace('</head>',tag+'</head>',1)

changed=subprocess.check_output(['git','diff','--name-only',BASE],cwd=ROOT).decode().splitlines()
# This regression suite targets the live quote and contact surfaces even on a clean checkout.
html_files=['ksiegowosc-spolka-z-oo.html','ksiegowosc-ecommerce.html','index.html','oferta.html','ksiegowosc-cit-estonski-online.html']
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
    expected=with_shared_consent(file,old)
    if file=='ksiegowosc-ecommerce.html':
        assert new==expected,'e-commerce changed outside consent'
    if file=='index.html':
        # The homepage pins the matching form and chat scripts across cached visits.
        expected=expected.replace('src="/assets/js/contact-form.js"', 'src="/assets/js/contact-form.js?v=5fddb5d7"', 1)
        expected=expected.replace('src="https://growthos-mu.vercel.app/lead-chat-ai.js"', 'src="https://growthos-mu.vercel.app/lead-chat-ai.js?v=417c86ca"', 1)
    assert after.scripts==HTML(expected).scripts,file+' existing executable scripts changed'
    expected_schema=before.schema
    if file=='index.html':
        assert after.links.count('#wycena-spolki') == 1 and 'wycena-spolki' in after.ids
        assert 'href="#wycena-spolki">Poproś o wycenę księgowości</a>' in new
        assert 'class="hp-form-card" id="wycena-spolki" tabindex="-1"' in new
        assert '--growthos-launcher-visibility: hidden' in new
        expected_schema=json.loads(json.dumps(before.schema).replace('/assets/logo.png','/favicon.png'))
    assert after.schema==expected_schema,file+' JSON-LD changed'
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

# Allow the three extra service contexts, launcher guard and in-page quote routing.
# Preserve the contracts, sources, delivery and consent-gated measurement verbatim.
contact='assets/js/contact-form.js'
script=(ROOT/contact).read_text(encoding='utf-8')
for service in ['produkcja','przeglad-ksiag','raport-zarzadu']:
    pattern=rf"^      '{service}': {{\n(?:        (?:label|topic|subject|className|note): '[^'\n]*',?\n){{5}}      }},\n"
    script,count=re.subn(pattern,'',script,flags=re.M)
    assert count==1,service
assert "window.location.hash === '#wycena-spolki'" in script
assert "applyContext(contexts['wycena-spolki'])" in script
assert "if (form.dataset.contactForm === 'home') keepActionsClear();" in script
approved=baseline(contact)
guard=script.index('  // The mobile launcher')
init=script.index('  function initForm(')
assert guard < init
script=script[:guard]+script[init:]
def protected_form_sections(code):
    routing=code.index('    if (form.elements.inquiry_source)')
    end=code.index('    // Without these APIs', routing)
    return code[:code.index('\n',routing)],code[end:]
assert protected_form_sections(script)==protected_form_sections(approved),'shared contact logic changed'
for file in ['assets/js/quote-config.mjs','assets/js/quote-engine.mjs','assets/js/quote-ui.mjs','robots.txt','CNAME']:
    assert (ROOT/file).read_text(encoding='utf-8').replace('\r\n','\n')==baseline(file).replace('\r\n','\n'), file+' changed'
# Legacy article scripts no longer own consent or emit leads on submit.
main=baseline('assets/js/main.js').replace('\r\n','\n')
main=main[:main.index('  // Consent Mode + Meta Pixel')].rstrip()+'\n});\n'
main=main[:main.index('      // Event lead dla GA4/GTM')]+main[main.index('      var button = leadForm'):]
assert (ROOT/'assets/js/main.js').read_text(encoding='utf-8')==main, 'article handlers changed'
finance='assets/js/zewnetrzny-dzial-finansowy.js'
expected=baseline(finance).split('      var consentKey =')[0].rstrip()+'\n    });\n'
assert (ROOT/finance).read_text(encoding='utf-8')==expected, 'finance handlers changed'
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
assert re.findall(section_pattern,html,re.S)==re.findall(section_pattern,baseline('ksiegowosc-spolka-z-oo.html'),re.S),'approved calculator changed'
assert all(marker not in widget for marker in ['data-sliders','data-tax-options','data-packages','data-conversions','data-mobile-total'])
assert 'data-fields' in widget and 'data-annual-notice' in widget
assert widget.count('data-value="total"')==1
old_promo=re.search(r'<aside class="quote-ecommerce-promo".*?</aside>',baseline('ksiegowosc-spolka-z-oo.html'),re.S).group()
assert old_promo in html,'ecommerce promo changed'
assert re.findall(r'\.quote-ecommerce[^{}]*\{[^}]*\}',baseline(css_file))==re.findall(r'\.quote-ecommerce[^{}]*\{[^}]*\}',(ROOT/css_file).read_text(encoding='utf-8')),'ecommerce promo styles changed'
print(json.dumps({'baseline':BASE,'files':report,'protectedFiles':'unchanged','internalRates':'absent'},ensure_ascii=False,indent=2))
