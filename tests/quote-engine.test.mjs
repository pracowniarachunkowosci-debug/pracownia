import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {quoteConfig as config} from '../assets/js/quote-config.mjs';
import {annualFee, calculateQuote, packageForTax, parseCount, quoteSummary, validate} from '../assets/js/quote-engine.mjs';

const sample = (changes = {}) => ({
  legal: 'zoo', tax: 'cit9', industry: 'services', model: 'services', foreign: 'no',
  domesticDocuments: '0', euDocuments: '0', nonEuDocuments: '0', bankOperations: '0', exchangeDifferences: '0', payrollPersons: '0',
  package: 'start', decemberPackage: 'same', payroll: false, oss: false,
  reports: false, foreignExtra: false, transfers: false, krs: false, other: '', ...changes
});

for (const [legal, label] of Object.entries(config.options.legal)) {
  test(`legal form ${label}: only sp. z o.o. receives package amounts`, () => {
    for (const [pkg, expected] of [['start',900], ['rozwoj',1400], ['strategia',2500]]) {
      for (const tax of ['classic', 'cit9', 'cit19', 'estonian', 'planned', 'unknown']) {
        // Filled-in package/quantities must not bypass the legal-form gate.
        const input = sample({legal, tax, package:pkg, payroll:true, payrollPersons:5});
        const result = calculateQuote(input);
        if (legal === 'zoo' && tax !== 'unknown') {
          if (tax === 'estonian' && pkg === 'start') assert.equal(result.status, 'invalid');
          else {
            assert.equal(result.route, 'standard');
            assert.equal(result.base, expected);
            assert.equal(result.knownMonthly, expected + 375);
          }
        } else {
          assert.equal(result.route, 'consultation');
          assert.equal(result.status, 'requires_manual_quote');
          assert.equal(result.monthlyTotal, null);
          for (const key of ['package','base','knownMonthly','lines','annual','krs']) assert.equal(result[key], undefined);
          const summary = quoteSummary(input, result);
          assert.ok(summary.includes(label));
          assert.match(summary, /konsultację i indywidualną wycenę/);
          assert.doesNotMatch(summary, /zł|Pakiet|Opłata roczna/);
        }
      }
    }
  });
}
test('all legal forms retain the individual e-commerce path without package amounts', () => {
  for (const legal of Object.keys(config.options.legal)) {
    for (const changes of [{industry:'ecommerce'}, {model:'ecommerce'}, {model:'mixed'}]) {
      const result = calculateQuote(sample({legal,...changes}));
      assert.equal(result.route,'ecommerce');
      assert.equal(result.monthlyTotal,null);
      assert.equal(result.base,undefined);
      assert.equal(result.annual,undefined);
    }
  }
});
test('payroll stays 75 per person in config, service description, FAQ and JSON-LD', () => {
  assert.deepEqual(config.payroll, {person:75});
  const offer = readFileSync(new URL('../oferta.html', import.meta.url), 'utf8');
  const visible = offer.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
  const faqText = 'Obsługa kadrowo-płacowa kosztuje 75 zł netto miesięcznie za osobę objętą rozliczeniem, niezależnie od rodzaju umowy.';
  assert.ok(visible.includes('Umowy cywilnoprawne i powołanie — 75 zł netto miesięcznie za osobę objętą obsługą'));
  assert.ok(visible.includes('Umowa o pracę — 75 zł netto miesięcznie za osobę objętą obsługą'));
  assert.ok(visible.includes(faqText));
  const schemas = [...offer.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));
  const faq = schemas.flatMap(schema=>schema['@graph'] || [schema]).find(node=>node['@type']==='FAQPage');
  const answer = faq.mainEntity.find(item=>item.name==='Ile kosztują kadry i płace?').acceptedAnswer.text;
  assert.ok(answer.startsWith(faqText));
  assert.doesNotMatch(offer, /(?:50|70) zł netto miesięcznie za (?:osobę|pracownika)/);
});

for (const tax of ['classic', 'cit9', 'cit19']) {
  for (const [pkg, expected] of [['start', 900], ['rozwoj', 1400], ['strategia', 2500]]) {
    test(`${tax} / ${pkg} preserves approved base and annual fee`, () => {
      const result = calculateQuote(sample({tax, package: pkg}));
      assert.equal(result.base, expected);
      assert.equal(result.knownMonthly, expected);
      assert.equal(result.annual.amount, expected);
      assert.equal(result.monthlyTotal, expected);
      assert.equal(result.status, 'estimate');
    });
  }
}
test('Estonian CIT rejects Start even if UI is bypassed', () => {
  assert.equal(calculateQuote(sample({tax:'estonian'})).status, 'invalid');
  assert.ok(validate(sample({tax:'estonian'}), 3).package);
});
for (const pkg of ['rozwoj', 'strategia']) test(`Estonian CIT has no extra charge in ${pkg}`, () => {
  const result = calculateQuote(sample({tax:'estonian', package:pkg}));
  assert.equal(result.knownMonthly, config.packages[pkg].monthly);
  assert.equal(result.lines.length, 1);
});
test('planned transition quotes ongoing base but never an implementation amount', () => {
  const result = calculateQuote(sample({tax:'planned'}));
  assert.equal(result.base, 900);
  assert.equal(result.monthlyTotal, null);
  assert.ok(result.manual.some(x => x.includes('wdrożenie')));
});
test('unknown tax and other legal entities go to consultation without price', () => {
  for (const changes of [{tax:'unknown'}, {legal:'other'}]) {
    const result = calculateQuote(sample(changes));
    assert.equal(result.route, 'consultation');
    assert.equal(result.knownMonthly, undefined);
    assert.equal(result.monthlyTotal, null);
  }
});
for (const changes of [{model:'ecommerce'}, {model:'mixed'}, {industry:'ecommerce'}, {industry:'ecommerce',tax:'unknown'}]) {
  test(`e-commerce routing never returns transaction or package pricing ${JSON.stringify(changes)}`, () => {
    const result = calculateQuote(sample(changes));
    assert.equal(result.route, 'ecommerce');
    assert.equal(result.base, undefined);
    assert.equal(result.annual, undefined);
    assert.equal(result.monthlyTotal, null);
  });
}
for (const [payrollPersons, expected] of [[0,900],[1,975],[2,1050],[5,1275],[30,3150]]) {
  test(`payroll ${payrollPersons} people uses 75 per person regardless of contract type`, () => {
    const result = calculateQuote(sample({payrollPersons,payroll:true}));
    assert.equal(result.knownMonthly,expected);
    assert.equal(result.annual.amount,900);
  });
}
test('unselected payroll is excluded and explicitly reported', () => {
  const result = calculateQuote(sample({payrollPersons:5}));
  assert.equal(result.knownMonthly,900);
  assert.ok(result.included.some(x => x.includes('nie zostały wybrane')));
});
for (const [bankOperations, expected] of [[0,900],[1,900],[2,900],[3,900],[100,1300],[10001,33223.1]]) test(`bank operations ${bankOperations} count once at half a document`, () => {
  const result = calculateQuote(sample({bankOperations}));
  assert.equal(result.knownMonthly,expected);
  assert.equal(result.volume.total,bankOperations/2);
  assert.equal(result.quantities.bankOperations,bankOperations);
  assert.equal(result.lines.length,1);
});
test('zero volume uses the first approved tier; unknown extra service prices stay null', () => {
  assert.equal(calculateQuote(sample()).monthlyTotal,900);
  for (const amount of Object.values(config.manual)) assert.equal(amount,null);
});
test('all selected unknown prices stay manual and absent from numeric subtotal', () => {
  const input = sample({transfers:true,krs:true,reports:true,foreignExtra:true,other:'Model finansowy'});
  const result = calculateQuote(input);
  assert.equal(result.knownMonthly,900);
  assert.equal(result.krs.amount,null);
  assert.equal(result.krs.status,'requires_manual_quote');
  assert.equal(result.krs.selected,true);
  assert.equal(result.manual.length,4);
  assert.equal(result.monthlyTotal,null);
  assert.match(quoteSummary(input,result),/Realizacja przelewów.*indywidualnej/);
});
test('OSS is included in Rozwoj/Strategia and manual in Start', () => {
  for (const pkg of ['rozwoj','strategia']) {
    const result = calculateQuote(sample({package:pkg,oss:true}));
    assert.equal(result.knownMonthly,config.packages[pkg].monthly);
    assert.ok(result.included.some(x => x.startsWith('VAT OSS')));
  }
  assert.ok(calculateQuote(sample({oss:true})).manual.some(x=>x.startsWith('VAT OSS')));
});
test('foreign sales trigger scope confirmation even without ticking extra service', () => {
  const result = calculateQuote(sample({foreign:'eu'}));
  assert.ok(result.manual.some(x=>x.includes('zagranicznych')));
});
test('December package alone determines closing, despite payroll and monthly package', () => {
  for (const [pkg, expected] of [['start',900],['rozwoj',1400],['strategia',2500]]) {
    assert.equal(annualFee(pkg),expected);
    const result = calculateQuote(sample({package:'strategia',decemberPackage:pkg,payroll:true,payrollPersons:20,krs:true}));
    assert.equal(result.annual.amount,expected);
    assert.equal(result.knownMonthly,4000);
  }
});
test('Estonian CIT cannot use December Start', () => {
  assert.equal(calculateQuote(sample({tax:'estonian',package:'rozwoj',decemberPackage:'start'})).status,'invalid');
});
for (const value of [' ', '-1', '1.5', '1e3', 'Infinity', 'NaN', '0x10', 'abc', null, undefined, true, 9007199254740992]) {
  test(`invalid counts are not silently zeroed: ${String(value)}`, () => {
    assert.equal(parseCount(value),null);
    for (const key of Object.keys(config.quantities)) assert.equal(calculateQuote(sample({[key]:value})).status,'invalid');
  });
}
test('safe integer overflow cannot yield an estimate', () => {
  assert.equal(calculateQuote(sample({payroll:true,payrollPersons:Number.MAX_SAFE_INTEGER})).status,'invalid');
});
test('invalid packages, enums, booleans and long messages cannot enter calculation', () => {
  for (const changes of [{package:'__proto__'},{decemberPackage:'bad'},{tax:'9'},{legal:'jdg'},{payroll:'false'},{other:'x'.repeat(1001)}]) {
    assert.equal(calculateQuote(sample(changes)).status,'invalid');
  }
  assert.throws(()=>annualFee('missing'),RangeError);
});

test('minimal single-page input needs no qualification fields or zero entry', () => {
  const empty = Object.fromEntries(Object.keys(config.quantities).map(key=>[key,'']));
  const input = {legal:'zoo',tax:'classic',package:'start',...empty};
  const result = calculateQuote(input);
  assert.equal(parseCount(''),0);
  assert.equal(result.knownMonthly,900);
  assert.equal(result.payrollCost,0);
  assert.deepEqual(result.quantities,Object.fromEntries(Object.keys(config.quantities).map(key=>[key,0])));
  assert.doesNotMatch(quoteSummary(input,result),/undefined|Branża:|Model działalności:|Sprzedaż zagraniczna:/);
});
test('Estonian selection promotes Start, preserves higher package, and classic unlocks Start', () => {
  assert.equal(packageForTax('estonian','start'),'rozwoj');
  assert.equal(packageForTax('estonian','rozwoj'),'rozwoj');
  assert.equal(packageForTax('estonian','strategia'),'strategia');
  assert.equal(packageForTax('classic','start'),'start');
  assert.equal(packageForTax('classic','rozwoj'),'rozwoj');
});
test('slider scales are central UI choices and never cap manually entered counts', () => {
  assert.deepEqual(Object.keys(config.sliders),Object.keys(config.quantities));
  for (const [key,scale] of Object.entries(config.sliders)) {
    assert.equal(scale.min,0); assert.equal(scale.initial,0); assert.equal(scale.step,1);
    const result = calculateQuote(sample({[key]:scale.max+10000,payroll:true}));
    assert.notEqual(result.status,'invalid');
    assert.equal(result.quantities[key],scale.max+10000);
  }
});
for (const [pkg,base] of [['start',900],['rozwoj',1400],['strategia',2500]]) {
  test(`single person count at 0/1/2/5/30 in ${pkg}: one payroll charge and unchanged annual basis`, () => {
    for (const count of [0,1,2,5,30]) {
      const input = sample({tax:'classic',package:pkg,domesticDocuments:20,euDocuments:10,nonEuDocuments:5,bankOperations:40,exchangeDifferences:8,payroll:true,payrollPersons:count});
      const result = calculateQuote(input);
      const packageCost={start:1700,rozwoj:2400,strategia:3400}[pkg];
      assert.equal(result.payrollCost,count*75);
      assert.equal(result.knownMonthly,packageCost+count*75);
      assert.equal(result.annual.amount,base);
      assert.equal(result.lines.length,count ? 2 : 1);
      assert.equal(result.monthlyTotal,packageCost+count*75);
      const summary=quoteSummary(input,result);
      assert.match(summary,/Dokumenty krajowe \/ miesiąc: 20/);
      assert.match(summary,/Operacje bankowe \/ miesiąc: 40/);
      assert.match(summary,/Dokumenty krajowe: 20 × 1 = 20/);
      assert.match(summary,/WNT, WDT i import usług z UE: 10 × 2 = 20/);
      assert.match(summary,/Import usług i towarów spoza UE: 5 × 5 = 25/);
      assert.match(summary,/Operacje bankowe: 40 \/ 2 = 20/);
      assert.match(summary,/Różnice kursowe: 8 \/ 4 = 2/);
      assert.match(summary,/Łącznie: 87 dokumentów przeliczeniowych. Próg: Powyżej 50 do 100/);
      assert.ok(summary.includes(config.volumeNotice));
      assert.doesNotMatch(summary,/Wyciągi|Rachunki bankowe/);
    }
  });
}
test('safe payroll multiplication cannot overflow when the base is added', () => {
  const count=Math.floor(Number.MAX_SAFE_INTEGER/7500);
  assert.equal(Number.isSafeInteger(count*7500),true);
  assert.equal(calculateQuote(sample({payroll:true,payrollPersons:count})).status,'invalid');
});

const approvedTiers = [
  [20,900,1400,2500],[50,1300,1900,2900],[100,1700,2400,3400],
  [150,2200,2900,3900],[200,2700,3400,4400],[250,3200,3900,4900],
  [300,3700,4400,5400],[350,4200,4900,5900],[400,4700,5400,6400]
];
for (const [packageIndex,pkg] of ['start','rozwoj','strategia'].entries()) {
  for (const [i,row] of approvedTiers.entries()) {
    const [upper]=row;
    test(`${pkg}: exact tier boundary ${upper}, next integer and fractional values`, () => {
      for (const offset of [0,0.25,0.5,0.75,1]) {
        const input=sample({package:pkg,domesticDocuments:upper,exchangeDifferences:offset*4});
        const result=calculateQuote(input);
        const expected=offset===0 ? row[packageIndex+1] : i<8 ? approvedTiers[i+1][packageIndex+1] : row[packageIndex+1]+offset*[6.2,7.2,8.2][packageIndex];
        assert.equal(result.volume.total,upper+offset);
        assert.equal(result.packageCost,expected);
        assert.equal(result.monthlyTotal,expected);
        assert.equal(result.annual.amount,[900,1400,2500][packageIndex]);
      }
    });
  }
  test(`${pkg}: 500 domestic + 1000 bank operations are 1000 equivalents with excess charged once`, () => {
    const result=calculateQuote(sample({package:pkg,domesticDocuments:500,bankOperations:1000,payroll:true,payrollPersons:5}));
    assert.equal(result.volume.total,1000);
    assert.equal(result.volume.excess,600);
    assert.equal(result.volume.tier.label,'Powyżej 400');
    assert.equal(result.packageCost,[8420,9720,11320][packageIndex]);
    assert.equal(result.monthlyTotal,[8795,10095,11695][packageIndex]);
    assert.equal(result.lines.length,2);
  });
}
for (const [key,count,total] of [
  ['domesticDocuments',21,21],['euDocuments',11,22],['nonEuDocuments',5,25],
  ['bankOperations',41,20.5],['exchangeDifferences',81,20.25]
]) test(`isolated conversion ${key}: ${count} -> ${total}`,()=>{
  const result=calculateQuote(sample({[key]:count}));
  assert.equal(result.volume.total,total);
  assert.equal(result.packageCost,1300);
  assert.equal(result.volume.breakdown.filter(row=>row.equivalents>0).length,1);
});
test('combined sample preserves 87 equivalents without double counting bank or FX',()=>{
  const result=calculateQuote(sample({domesticDocuments:20,euDocuments:10,nonEuDocuments:5,bankOperations:40,exchangeDifferences:8}));
  assert.deepEqual(result.volume.breakdown.map(row=>row.equivalents),[20,20,25,20,2]);
  assert.equal(result.volume.total,87);
  assert.equal(result.packageCost,1700);
});
test('bank and FX fractions add exactly, including quarter-grosz-free excess pricing',()=>{
  for (const [bankOperations,exchangeDifferences,total,price] of [[1,1,400.75,4704.65],[1,2,401,4706.2],[0,1,400.25,4701.55]]) {
    const result=calculateQuote(sample({domesticDocuments:400,bankOperations,exchangeDifferences}));
    assert.equal(result.volume.total,total);
    assert.equal(result.monthlyTotal,price);
    assert.ok(Number.isInteger(result.volume.amountCents));
    assert.doesNotMatch(quoteSummary(sample(),result),/4705 zł|4702 zł/);
  }
});
test('volume overflow and exact-money overflow are rejected instead of losing precision',()=>{
  for (const key of Object.keys(config.volume.categories)) {
    const result=calculateQuote(sample({[key]:Number.MAX_SAFE_INTEGER}));
    assert.equal(result.status,'invalid');
    assert.ok(result.errors[key]);
  }
  assert.equal(calculateQuote(sample({exchangeDifferences:100000000000000})).status,'invalid');
});
test('annual closing ignores even a large monthly volume and a December package change',()=>{
  for (const [pkg,annual] of [['start',900],['rozwoj',1400],['strategia',2500]]) {
    const result=calculateQuote(sample({package:'strategia',decemberPackage:pkg,domesticDocuments:1000,payroll:true,payrollPersons:30,krs:true}));
    assert.equal(result.monthlyTotal,13570);
    assert.equal(result.annual.amount,annual);
    assert.equal(result.krs.amount,null);
  }
});
test('pricing configuration is complete and consistent with approved annual bases',()=>{
  assert.equal(config.volume.overage.method,'last_tier_plus_excess');
  assert.deepEqual(config.volume.overage.rateCents,{start:620,rozwoj:720,strategia:820});
  for (const [key,pkg] of Object.entries(config.packages)) assert.equal(pkg.monthly,config.volume.tiers[0].prices[key]);
});
