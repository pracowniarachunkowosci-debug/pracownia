import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {quoteConfig as config} from '../assets/js/quote-config.mjs';
import {calculateQuote, estimateText, parseCount, quoteSummary} from '../assets/js/quote-engine.mjs';

const sample = (changes={}) => ({documents:0,bankOperations:0,employees:0,...changes});
const tiers=[[20,900],[50,1300],[100,1700],[150,2200],[200,2700],[250,3200],[300,3700],[350,4200],[400,4700]];

test('exactly three fields; unchanged Start tiers, payroll and excess prices',()=>{
  assert.deepEqual(Object.keys(config.fields),['documents','bankOperations','employees']);
  assert.deepEqual(config.startTiers,tiers.map(([upTo,price])=>({upTo,price})));
  assert.equal(config.payrollPerPerson,75);
  assert.equal(config.bankOperationsPerDocument,2);
  assert.equal(config.excessRateCents,620);
  // Compare to the actual approved main, not only to a duplicated test fixture.
  const source=execFileSync('git',['show','c71043fba39708a6422ffad7e3a95e9f7d3c7267:assets/js/quote-config.mjs'],{encoding:'utf8'});
  const old=Function(source.replace('export const quoteConfig =','return'))();
  assert.deepEqual(config.startTiers,old.volume.tiers.map(row=>({upTo:row.upTo,price:row.prices.start})));
  assert.equal(config.excessRateCents,old.volume.overage.rateCents.start);
  assert.equal(config.payrollPerPerson,old.payroll.person);
});
for (const [i,[boundary,price]] of tiers.entries()) test(`Start boundary ${boundary}, +0.5 and +1 without rounding`,()=>{
  for (const extra of [0,0.5,1]) {
    const result=calculateQuote(sample({documents:boundary,bankOperations:extra*2}));
    const expected=extra===0 ? price : i<8 ? tiers[i+1][1] : price+extra*6.2;
    assert.equal(result.status,'estimate');
    assert.equal(result.equivalentDocuments,boundary+extra);
    assert.equal(result.monthlyTotal,expected);
  }
});
for (const people of [0,1,2,5,30]) test(`${people} employees at 75 PLN each, added once`,()=>{
  assert.equal(calculateQuote(sample({employees:people})).monthlyTotal,900+people*75);
  assert.equal(calculateQuote(sample({documents:35,bankOperations:40,employees:people})).monthlyTotal,1700+people*75);
});
test('all domestic and foreign documents are one count, plus half the bank count',()=>{
  const result=calculateQuote(sample({documents:35,bankOperations:40,employees:5}));
  assert.equal(result.equivalentDocuments,55);
  assert.equal(result.monthlyTotal,2075);
  assert.deepEqual(result.quantities,{documents:35,bankOperations:40,employees:5});
});
test('bank-only volumes and odd operation counts',()=>{
  for (const [bankOperations,total] of [[1,900],[40,900],[41,1300],[100,1300],[101,1700],[800,4700],[801,4703.1]]) {
    const result=calculateQuote(sample({bankOperations}));
    assert.equal(result.equivalentDocuments,bankOperations/2);
    assert.equal(result.monthlyTotal,total);
  }
});
test('500 documents plus 1000 operations = 1000 equivalents, with excess charged only above 400',()=>{
  assert.equal(calculateQuote(sample({documents:500,bankOperations:1000})).monthlyTotal,8420);
  const result=calculateQuote(sample({documents:500,bankOperations:1000,employees:5}));
  assert.equal(result.equivalentDocuments,1000);
  assert.equal(result.monthlyTotal,8795);
});
test('precise numbers are not capped by the previous slider limits',()=>{
  const result=calculateQuote({documents:5001,bankOperations:10001,employees:51});
  assert.deepEqual(result.quantities,{documents:5001,bankOperations:10001,employees:51});
  assert.equal(result.equivalentDocuments,10001.5);
  assert.equal(result.monthlyTotal,68054.3);
});
test('empty fields mean zero; no annual fee is added to the monthly result',()=>{
  const result=calculateQuote({documents:'',bankOperations:'',employees:''});
  assert.equal(parseCount(''),0);
  assert.equal(result.monthlyTotal,900);
  assert.deepEqual(result.quantities,{documents:0,bankOperations:0,employees:0});
});
for (const value of [' ','-1','1.5','1e3','Infinity','NaN','0x10','abc',null,undefined,true,9007199254740992]) test(`invalid counts never become zero: ${String(value)}`,()=>{
  assert.equal(parseCount(value),null);
  for (const key of Object.keys(config.fields)) {
    const result=calculateQuote(sample({[key]:value}));
    assert.equal(result.status,'invalid');
    assert.ok(result.errors[key]);
    assert.equal(result.monthlyTotal,undefined);
    assert.equal(quoteSummary(result),'');
  }
});
test('overflow in volume, money and payroll addition is rejected',()=>{
  for (const key of Object.keys(config.fields)) assert.equal(calculateQuote(sample({[key]:Number.MAX_SAFE_INTEGER})).status,'invalid');
  assert.equal(calculateQuote(sample({documents:100000000000000})).status,'invalid');
  const employees=Math.floor(Number.MAX_SAFE_INTEGER/7500);
  assert.equal(Number.isSafeInteger(employees*7500),true);
  assert.equal(calculateQuote(sample({employees})).status,'invalid');
});
test('one current starting estimate in the summary, no formulas, tax assumptions or package selection',()=>{
  const result=calculateQuote(sample({documents:35,bankOperations:40,employees:5}));
  assert.equal(estimateText(result),'Szacunkowy koszt od 2075 zł netto miesięcznie');
  const summary=quoteSummary(result);
  assert.match(summary,/Liczba dokumentów miesięcznie: 35/);
  assert.match(summary,/Liczba operacji bankowych miesięcznie: 40/);
  assert.match(summary,/Liczba pracowników: 5/);
  assert.ok(summary.includes(estimateText(result)));
  assert.ok(summary.includes(config.annualNotice));
  assert.equal((summary.match(/Szacunkowy koszt od/g)||[]).length,1);
  assert.doesNotMatch(summary,/przeliczeniow|×| = |CIT|Pakiet Rozwój|Pakiet Strategia/);
});
