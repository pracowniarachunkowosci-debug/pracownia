import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteConfig as config} from '../assets/js/quote-config.mjs';
import {annualFee, calculateQuote, parseCount, quoteSummary, validate} from '../assets/js/quote-engine.mjs';

const sample = (changes = {}) => ({
  legal: 'zoo', tax: 'cit9', industry: 'services', model: 'services', foreign: 'no',
  purchases: '40', statements: '2', civil: '0', employment: '0', accounts: '1',
  package: 'start', decemberPackage: 'same', payroll: false, oss: false,
  reports: false, foreignExtra: false, transfers: false, krs: false, other: '', ...changes
});

for (const tax of ['cit9', 'cit19']) {
  for (const [pkg, expected] of [['start', 900], ['rozwoj', 1400], ['strategia', 2500]]) {
    test(`${tax} / ${pkg} preserves approved base and annual fee`, () => {
      const result = calculateQuote(sample({tax, package: pkg}));
      assert.equal(result.base, expected);
      assert.equal(result.knownMonthly, expected);
      assert.equal(result.annual.amount, expected);
      assert.equal(result.monthlyTotal, null);
      assert.equal(result.status, 'requires_manual_quote');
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
for (const [civil, employment, expected] of [[0,0,900],[1,0,975],[0,1,975],[2,3,1275],[10,20,3150]]) {
  test(`payroll ${civil}/${employment} uses 75 for both contracts`, () => {
    const result = calculateQuote(sample({civil,employment,payroll:true}));
    assert.equal(result.knownMonthly,expected);
    assert.equal(result.annual.amount,900);
  });
}
test('unselected payroll is excluded and explicitly reported', () => {
  const result = calculateQuote(sample({civil:2,employment:3}));
  assert.equal(result.knownMonthly,900);
  assert.ok(result.included.some(x => x.includes('nie zostały wybrane')));
});
for (const statements of [0,1,2,3,100]) test(`bank statements ${statements} do not become free or per-operation charges`, () => {
  const result = calculateQuote(sample({statements}));
  assert.equal(result.knownMonthly,900);
  assert.equal(result.monthlyTotal,null);
  assert.ok(result.manual.some(x => x.includes('wyciągów')));
});
test('zero documents still cannot prove an approved package limit', () => {
  assert.equal(calculateQuote(sample({purchases:0,statements:0})).monthlyTotal,null);
  assert.equal(config.packages.start.documentLimit,null);
  assert.equal(config.packages.start.documentOverage,null);
  for (const amount of Object.values(config.manual)) assert.equal(amount,null);
});
test('all selected unknown prices stay manual and absent from numeric subtotal', () => {
  const input = sample({transfers:true,krs:true,reports:true,foreignExtra:true,other:'Model finansowy'});
  const result = calculateQuote(input);
  assert.equal(result.knownMonthly,900);
  assert.equal(result.krs.amount,null);
  assert.equal(result.krs.status,'requires_manual_quote');
  assert.equal(result.krs.selected,true);
  assert.equal(result.manual.length,5);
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
    const result = calculateQuote(sample({package:'strategia',decemberPackage:pkg,payroll:true,civil:20,krs:true}));
    assert.equal(result.annual.amount,expected);
    assert.equal(result.knownMonthly,4000);
  }
});
test('Estonian CIT cannot use December Start', () => {
  assert.equal(calculateQuote(sample({tax:'estonian',package:'rozwoj',decemberPackage:'start'})).status,'invalid');
});
for (const value of ['', ' ', '-1', '1.5', '1e3', 'Infinity', 'NaN', '0x10', 'abc', null, undefined, true, 9007199254740992]) {
  test(`invalid counts are not silently zeroed: ${String(value)}`, () => {
    assert.equal(parseCount(value),null);
    assert.equal(calculateQuote(sample({statements:value})).status,'invalid');
  });
}
test('safe integer overflow cannot yield an estimate', () => {
  assert.equal(calculateQuote(sample({payroll:true,civil:Number.MAX_SAFE_INTEGER})).status,'invalid');
});
test('invalid packages, enums, booleans and long messages cannot enter calculation', () => {
  for (const changes of [{package:'__proto__'},{decemberPackage:'bad'},{tax:'9'},{legal:'jdg'},{payroll:'false'},{other:'x'.repeat(1001)}]) {
    assert.equal(calculateQuote(sample(changes)).status,'invalid');
  }
  assert.throws(()=>annualFee('missing'),RangeError);
});
