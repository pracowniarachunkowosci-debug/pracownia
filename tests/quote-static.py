"""Verify changes against the approved baseline without sending any network requests."""
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urlparse, unquote
import json, re, subprocess, hashlib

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
    labels = {'index.html':'home_calendly_v3', 'ksiegowosc-ecommerce.html':'landing_ecommerce_calendly',
              'ksiegowosc-spolka-z-oo.html':'landing_spolka_z_oo_calendly'}
    label = labels.get(file, 'oferta_calendly')
    pixel = '' if file == 'index.html' else ' data-booking-meta'
    tag = f'  <script defer src="/assets/js/cookie-settings.js?v=9c72a2ba" data-booking-label="{label}"{pixel} data-meta></script>\n'
    return (html[:i] + html[j+1:]).replace('</head>',tag+'</head>',1)

# Only the old booking listener is replaced. Compare all remaining script text
# against BASE, including the surrounding DOMContentLoaded handler.
def without_booking_handler(text,file):
    prefix="      document.querySelectorAll('.js-track-calendly')"
    assert text.count(prefix)==1, file
    start=text.index(prefix)
    if file=='index.html':
        start=text.index('      function analyticsConsentGranted()')
    end=text.index('\n',text.index("event_label:",start))
    if file!='ksiegowosc-ecommerce.html':
        end=text.index('\n      });',end)+len('\n      });')
    assert text[start:end].count('click_calendly')==1
    return text[:start]+text[end+1:]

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
    expected=expected.replace('quote-ui.mjs"', 'quote-ui.mjs?v=95e4d82a"')
    expected=expected.replace('quote-calculator.css"', 'quote-calculator.css?v=b40aae65"')
    expected=without_booking_handler(expected,file)
    if file in ('ksiegowosc-ecommerce.html','ksiegowosc-spolka-z-oo.html'):
        expected=expected.replace('src="assets/js/contact-form.js"', 'src="assets/js/contact-form.js?v=6d766a41"', 1)
    if file=='ksiegowosc-ecommerce.html':
        old_logo='"logo": "https://pracowniarachunkowosci.pl/assets/logo.png"'
        new_logo='"logo": "https://pracowniarachunkowosci.pl/ig-image.jpg"'
        assert expected.count(old_logo)==1
        expected=expected.replace(old_logo,new_logo)
        assert new==expected,'e-commerce changed outside consent and publisher logo'
    if file=='index.html':
        # The seven URL parameters are now read only on submission.
        snippet = """      var params = new URLSearchParams(window.location.search);
      ['utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid'].forEach(function (param) {
        var input = document.querySelector('input[name="' + param + '"]');
        if (input && params.get(param)) input.value = params.get(param);
      });

"""
        assert expected.count(snippet)==1
        expected=expected.replace(snippet,'')
        for field in ('utm_source','utm_medium','utm_campaign','utm_term','utm_content','gclid','fbclid'):
            expected=expected.replace(f'name="{field}" />',f'name="{field}" disabled />')
        # The homepage pins the matching form and chat scripts across cached visits.
        expected=expected.replace('src="/assets/js/contact-form.js"', 'src="/assets/js/contact-form.js?v=6d766a41"', 1)
        expected=expected.replace('src="https://growthos-mu.vercel.app/lead-chat-ai.js"', 'src="https://growthos-mu.vercel.app/lead-chat-ai.js?v=417c86ca"', 1)
    if file in ('index.html','oferta.html'):
        expected=expected.replace('</head>', '<script defer src="/assets/js/finance.js?v=1890c9bc"></script>\n</head>',1)
        expected=expected.replace('lead-chat-ai.js"', 'lead-chat-ai.js?v=417c86ca"',1)
    if file in ('ksiegowosc-cit-estonski-online.html','ksiegowosc-spolka-z-oo.html'):
        expected=expected.replace('</head>', '<script defer data-actions-only src="/assets/js/finance.js?v=1890c9bc"></script>\n</head>',1)
    assert after.scripts==HTML(expected).scripts,file+' existing executable scripts changed'
    expected_schema=before.schema
    if file=='ksiegowosc-ecommerce.html':
        expected_schema=HTML(expected).schema
    if file=='index.html':
        assert after.links.count('#wycena-spolki') == 1 and 'wycena-spolki' in after.ids
        assert 'href="#wycena-spolki">Poproś o wycenę księgowości</a>' in new
        assert 'class="hp-form-card" id="wycena-spolki" tabindex="-1"' in new
        assert '--growthos-launcher-visibility: hidden' in (ROOT/'assets/css/finance.css').read_text(encoding='utf-8')
        expected_schema=json.loads(json.dumps(before.schema).replace('/assets/logo.png','/ig-image.jpg'))
    if file=='oferta.html':
        catalog=next(n for graph in expected_schema for n in graph['@graph'] if n['@type']=='OfferCatalog')
        items=catalog['itemListElement']
        domain='https://pracowniarachunkowosci.pl/'
        for offer in items:
            if offer['name']=='Księgowość e-commerce':
                offer['url']=domain+'ksiegowosc-ecommerce.html'
                offer['itemOffered']['name']=offer['name']
            if offer['name']=='Raporty i controlling':
                offer['url']=domain+'raporty-zarzadcze-controlling.html'
        services=[
            ('Zewnętrzny dział finansowy','zewnetrzny-dzial-finansowy'),
            ('Prognoza płynności finansowej','zarzadzanie-plynnoscia-finansowa'),
            ('Partner finansowy dla zarządu','partner-finansowy-dla-firm'),
            ('Automatyzacja finansów i księgowości','automatyzacja-finansow-i-ksiegowosci'),
            ('Księgowość firmy produkcyjnej','ksiegowosc-firm-produkcyjnych'),
            ('Przegląd ksiąg spółki','przeglad-ksiag-spolki'),
            ('Księgowość fundacji rodzinnej','ksiegowosc-fundacji-rodzinnej')]
        items[4:4]=[{'@type':'Offer','name':name,'url':domain+slug+'.html',
                      'itemOffered':{'@type':'Service','name':name}} for name,slug in services]
        for offer in items:
            url=offer['url'].removeprefix(domain).removeprefix('oferta.html')
            assert url in [link.lstrip('/') for link in after.links], url
        assert 'materiałach w repozytorium' not in new
        assert len(re.findall(r'href="/\?service=wycena-spolki#kontakt">\s*Poproś o wstępną wycenę',new))==2
    assert after.schema==expected_schema,file+' JSON-LD changed'
    assert [f for f in after.forms if f['attrs'].get('id')!='quote-form']==[f for f in HTML(expected).forms if f['attrs'].get('id')!='quote-form'],file+' contact form contract changed'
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

# Allow explicit service contexts, the shared launcher guard and in-page quote routing.
# Preserve the contracts, sources, delivery and consent-gated measurement verbatim.
contact='assets/js/contact-form.js'
script=(ROOT/contact).read_text(encoding='utf-8')
cit_context="""      'estonski-cit': {
        label: 'Wycena księgowości na estońskim CIT',
        topic: 'Estoński CIT',
        subject: 'Estoński CIT - nowe zapytanie',
        heading: 'Wyceń księgowość na estońskim CIT',
        intro: 'Ustalmy, czy spółka potrzebuje bieżącej obsługi, czy dopiero planuje przejście.',
        placeholder: 'Np. Jesteśmy już na estońskim CIT. Chcemy co miesiąc uzgadniać wypłaty dla wspólników.',
        note: 'Opisz skalę działalności, planowany termin i rodzaje rozliczeń ze wspólnikami. Pomiń dane osobowe i dokumenty.'
      },
"""
assert script.count(cit_context)==1
script=script.replace(cit_context,'')
for service in ('zewnetrzny-dzial-finansowy','raport-zarzadu','analiza-finansowa',
                'plynnosc-finansowa','partner-finansowy','automatyzacja-finansow'):
    # The descriptive fields are allowed only in these exact service contexts.
    i=script.index("      '"+service+"': {")
    j=script.index('      },',i)
    block=script[i:j]
    block,n=re.subn(r"        financial: true,\n        heading: '[^'\n]+',\n        intro: '[^'\n]+',\n        placeholder: '[^'\n]+',\n",'',block)
    assert n==1,service
    if service=='zewnetrzny-dzial-finansowy':
        old=baseline(contact)
        old_note=old[old.index('        note:',old.index("      'zewnetrzny-dzial-finansowy': {")):].splitlines()[0]
        block=block.replace("        note: 'Napisz, kto prowadzi księgi i jakiej informacji brakuje do decyzji.'",old_note)
    script=script[:i]+block+script[j:]
for service in ['produkcja','przeglad-ksiag','raport-zarzadu',
                'analiza-finansowa','plynnosc-finansowa','partner-finansowy','automatyzacja-finansow']:
    pattern=rf"^      '{service}': {{\n(?:        (?:label|topic|subject|className|note): '[^'\n]*',?\n){{5}}      }},\n"
    script,count=re.subn(pattern,'',script,flags=re.M)
    assert count==1,service
assert "window.location.hash === '#wycena-spolki'" in script
assert "applyContext(contexts['wycena-spolki'])" in script
guard=(ROOT/'assets/js/finance.js').read_text(encoding='utf-8')
assert "classList.toggle('hp-clear-actions', overlap)" in guard
assert all(token in guard for token in ('bubble.top - 8', 'bubble.bottom + 8', 'bubble.right + 8', 'bubble.left - 8'))
assert 'launcher?.getBoundingClientRect()' in guard and '.hp-form-card' in guard
assert "form.elements.topic.addEventListener('change'" in script
approved=baseline(contact)
def protected_form_sections(code):
    routing=code.index('    if (form.elements.inquiry_source)')
    end=code.index('    // Without these APIs', routing)
    return code[:code.index('\n',routing)],code[end:]
assert protected_form_sections(script)==protected_form_sections(approved),'shared contact logic changed'
for file in ['assets/js/quote-config.mjs','assets/js/quote-engine.mjs','assets/js/quote-ui.mjs','robots.txt','CNAME']:
    actual=(ROOT/file).read_text(encoding='utf-8')
    expected=baseline(file).replace('\r\n','\n')
    if file=='assets/js/quote-ui.mjs':
        # The approved CIT exclusion, formdata guard and focus change are confined to this adapter.
        assert hashlib.sha256(actual.encode()).hexdigest()=='95e4d82afce671eb7e432090a2e5569f105c1bd1af35ad20a80da818e0462e73'
        assert actual[actual.index('  const controls'):actual.index('  function syncTopic')] == expected[expected.index('  const controls'):expected.index('  function clearAttachment')]
        assert actual[actual.index("  form.addEventListener('submit'"):] == expected[expected.index("  form.addEventListener('submit'"):]
    else:
        assert actual==expected,file+' changed'
# Legacy article scripts no longer own consent or emit leads on submit.
main=baseline('assets/js/main.js').replace('\r\n','\n')
main=main[:main.index('  // Consent Mode + Meta Pixel')].rstrip()+'\n});\n'
main=main[:main.index('      // Event lead dla GA4/GTM')]+main[main.index('      var button = leadForm'):]
assert (ROOT/'assets/js/main.js').read_text(encoding='utf-8')==main, 'article handlers changed'
finance='assets/js/zewnetrzny-dzial-finansowy.js'
expected=baseline(finance).split('      var consentKey =')[0].rstrip()+'\n    });\n'
expected=without_booking_handler(expected,finance)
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
assert re.findall(section_pattern,html.replace('                  <p class="quote-package">Pakiet Start</p>\n',''),re.S)==re.findall(section_pattern,baseline('ksiegowosc-spolka-z-oo.html'),re.S),'approved calculator changed'
assert all(marker not in widget for marker in ['data-sliders','data-tax-options','data-packages','data-conversions','data-mobile-total'])
assert 'data-fields' in widget and 'data-annual-notice' in widget
assert widget.count('data-value="total"')==1
old_promo=re.search(r'<aside class="quote-ecommerce-promo".*?</aside>',baseline('ksiegowosc-spolka-z-oo.html'),re.S).group()
assert old_promo in html,'ecommerce promo changed'
assert re.findall(r'\.quote-ecommerce[^{}]*\{[^}]*\}',baseline(css_file))==re.findall(r'\.quote-ecommerce[^{}]*\{[^}]*\}',(ROOT/css_file).read_text(encoding='utf-8')),'ecommerce promo styles changed'
print(json.dumps({'baseline':BASE,'files':report,'protectedFiles':'unchanged','internalRates':'absent'},ensure_ascii=False,indent=2))

# Finance landings and service routes. Keep all existing constraints above.
from xml.etree import ElementTree
finance_pages=['zarzadzanie-plynnoscia-finansowa','partner-finansowy-dla-firm',
               'automatyzacja-finansow-i-ksiegowosci','analizy-finansowe-raportowanie',
               'raporty-zarzadcze-controlling','zewnetrzny-dzial-finansowy']
finance_keys=['plynnosc-finansowa','partner-finansowy','automatyzacja-finansow',
              'analiza-finansowa','raport-zarzadu','zewnetrzny-dzial-finansowy']
sitemap=[node.text for node in ElementTree.parse(ROOT/'sitemap.xml').iterfind('.//{*}loc')]
def local(file): return (ROOT/file).read_text(encoding='utf-8')
def table_values(doc):
    return [[re.sub('<[^>]+>','',v) for v in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>',row)]
            for row in re.findall(r'<tr>(.*?)</tr>',doc,re.S)][1:]
titles=set()
for i,slug in enumerate(finance_pages+['doswiadczenie','index','oferta']):
    file=slug+'.html'
    text=local(file)
    doc=HTML(text)
    assert len(set(doc.ids))==len(doc.ids),file
    assert len(re.findall(r'<h1\b',text))==1,file
    assert '/assets/js/finance.js?v=1890c9bc' in doc.links
    assert '/assets/css/finance.css?v=4d14d2d3' in doc.links
    if 'lead-chat-ai.js' in text:
        assert 'lead-chat-ai.js?v=417c86ca' in text and 'data-bottom="104px"' in text
    missing=broken(file,doc,local)
    assert not missing,(file,missing)
    if i < len(finance_keys):
        assert '/?service='+finance_keys[i]+'#kontakt' in doc.links
    if i<3:
        url='https://pracowniarachunkowosci.pl/'+file
        assert doc.canonical==[url] and sitemap.count(url)==1 and url in local('llms.txt')
        assert 'noindex' not in text and 'Dane demonstracyjne' in text
        for parent in ['oferta','zewnetrzny-dzial-finansowy','doswiadczenie']:
            assert '/'+file in HTML(local(parent+'.html')).links or '/'+file+'#przyklad' in HTML(local(parent+'.html')).links
        title=re.search('<title>(.*?)</title>',text)[1]
        assert title not in titles
        titles.add(title)
        service,crumbs,faq=doc.schema[0]['@graph']
        assert service['url']==crumbs['itemListElement'][-1]['item']==url
        assert service['description']==next(a['content'] for a in doc.seo if a['name']=='description')
        for key,val in [('url',url),('title',title),('description',service['description'])]:
            assert f'property="og:{key}" content="{val}"' in text
        assert 3<=len(faq['mainEntity'])<=5
        for q in faq['mainEntity']:
            assert '<summary>'+q['name']+'</summary><p>'+q['acceptedAnswer']['text']+'</p>' in text
    if i==0:
        scenarios=[]
        for t in re.findall(r'<table class="fin-table">.*?</table>',text,re.S):
            rows=[[int(v.replace('−','-').replace(' ','')) for v in row] for row in table_values(t)]
            assert len(rows)==13
            for j,(week,start,inflow,outflow,end) in enumerate(rows):
                assert week==j+1 and end==start+inflow-outflow
                if j: assert start==rows[j-1][-1]
            scenarios.append(rows)
        plan,delay=scenarios
        assert plan[3]==[4,85000,120000,185000,20000] and delay[3]==[4,85000,80000,185000,-20000]
        for j,(a,b) in enumerate(zip(plan,delay)):
            assert b[2]-a[2]=={3:-40000,5:40000}.get(j,0) and a[3]==b[3]
        assert delay[4][-1]==-10000 and sum(row[-1]<0 for row in delay)==2
        assert plan[5][-1]==delay[5][-1]==55000 and plan[-1][-1]==delay[-1][-1]
        print('13 weeks PASS, closing balances', plan[-1][-1],delay[-1][-1])
    if i==1:
        from decimal import Decimal
        rows=table_values(text)
        for col in (1,2):
            income,cost,margin=[Decimal(row[col].replace(',','.')) for row in rows[:3]]
            assert income-cost==margin and 100*margin/income==Decimal(rows[3][col].strip('%'))
        target=Decimal('0.75')
        revenue=cost/target
        assert revenue==Decimal('232.4') and '232,4 tys. zł' in text
        assert round((revenue/income-1)*100,2)==Decimal('10.67') and '10,67%' in text
        assert income*target==Decimal('157.5') and '157,5 tys. zł' in text
        assert cost-income*target==Decimal('16.8') and '16,8 tys. zł' in text
        assert rows[3][1:]==['25%','17%','−8 pkt proc.']
    if i==2:
        matched,*exceptions=[int(r[1].replace(' ','')) for r in table_values(text)]
        assert matched==1160 and len(exceptions)==2 and sum(exceptions)==40 and matched+sum(exceptions)==1200
for anchor in ('przykladowy-raport','demo'):
    assert anchor in HTML(local(finance_pages[4]+'.html')).ids
assert local(finance_pages[4]+'.html').count('https://pracowniarachunkowosci-debug.github.io/Accounting-Office-Automation/demo.html')>=2
print('9 pages, internal links, metadata, anchors and calculations PASS')

for file in ('index.html','ksiegowosc-spolka-z-oo.html'):
    doc=local(file)
    control=re.search(r'<select[^>]+name="documents"[^>]*>(.*?)</select>',doc,re.S)[1]
    assert control.strip().startswith('<option value="" selected disabled>Wybierz przedział</option>')
    assert control.count('selected')==1 and '<option>nie wiem</option>' in control
for node in HTML(local(finance_pages[3]+'.html')).schema:
    for faq in node.get('@graph',[node]):
        if faq.get('@type')=='FAQPage':
            assert any(q['acceptedAnswer']['text'].startswith('Możesz zachować obecne biuro.') for q in faq['mainEntity'])
            for q in faq['mainEntity']:
                assert q['acceptedAnswer']['text'] in local(finance_pages[3]+'.html').split('<body')[1]
print('Campaign controls, OfferCatalog, document choices and margin scenarios PASS')

# SEO entry points and local navigation added after the finance review.
from html import unescape

def normalized(text):
    return re.sub(r'\W+', '', unescape(re.sub(r'<[^>]+>', ' ', text)).lower())

entries = ['blog/index', 'blog/zmiana-biura', 'blog/ile-kosztuje-ksiegowosc-spolki-z-oo',
           'blog/controlling-kpi', 'blog/raport-miesieczny-dla-zarzadu-spolki-z-oo',
           'blog/spolka-na-estonskim-cit-co-kontrolowac', 'ksiegowosc-cit-estonski-online',
           'ksiegowosc-spolka-z-oo', 'ksiegowosc-online-spolka-z-oo', 'zmiana-biura-rachunkowego',
           'raporty-zarzadcze-controlling']
titles, descriptions = set(), set()
for slug in entries:
    file = slug + '.html'
    text = local(file)
    doc = HTML(text)
    url = 'https://pracowniarachunkowosci.pl/' + ('blog/' if slug=='blog/index' else file)
    assert doc.canonical == [url] and sitemap.count(url)==1, file
    assert re.findall(r'<meta property="og:url" content="([^"]+)"',text) == [url],file
    assert not broken(file,doc,local), (file,broken(file,doc,local))
    assert len(set(doc.ids))==len(doc.ids),file
    assert all(not re.search(r'[?&](utm_\w+|gclid|fbclid)=',link) for link in doc.links if not urlparse(link).netloc),file
    title, = re.findall(r'<title>(.*?)</title>',text,re.S)
    h1, = re.findall(r'<h1\b[^>]*>(.*?)</h1>',text,re.S)
    desc, = [a['content'] for a in doc.seo if a['name']=='description']
    robots, = [a['content'] for a in doc.seo if a['name']=='robots']
    assert title.strip() and normalized(h1) and desc.strip() and 'noindex' not in robots, file
    assert title not in titles and desc not in descriptions, file
    titles.add(title)
    descriptions.add(desc)
    visible = normalized(re.sub(r'<script\b.*?</script>', '', text.split('<body',1)[1], flags=re.S))
    for schema in doc.schema:
        for node in schema.get('@graph',[schema]) if isinstance(schema,dict) else schema:
            if node.get('@type')=='FAQPage':
                for item in node['mainEntity']:
                    assert normalized(item['acceptedAnswer']['text']) in visible, (file,item['name'])
            if node.get('@type') in ['Article','BlogPosting']:
                assert normalized(node['headline'])==normalized(h1),file
                assert node['dateModified'] in re.findall(r'<meta property="article:modified_time" content="([^"]+)"',text),file
assert 'https://pracowniarachunkowosci.pl/blog/index.html' not in sitemap
assert 'href="index.html"' not in local('blog/index.html')
assert local('ksiegowosc-cit-estonski-online.html').count('href="/?service=estonski-cit#kontakt"')==3
assert 'href="../ksiegowosc-ecommerce.html#indywidualna-wycena"' in local(entries[2]+'.html')
print('SEO: titles, headings, JSON-LD, dates, links, canonical and sitemap PASS',len(entries))
