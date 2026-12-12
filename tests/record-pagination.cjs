const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const source = fs.readFileSync('wzq.html', 'utf8');
const start = source.indexOf('  let recordPage = -1');
const end = source.indexOf("  $('recordPrev').addEventListener", start);
const elements = {};
const c = {
  N: 15, BLACK: 1,
  document: {documentElement: {clientWidth: 390}},
  state: {history: Array.from({length:225}, (_,i)=>({i,color:i%2?2:1}))},
  studyRecord: () => c.state.history,
  $: id => elements[id] ||= {textContent:'', innerHTML:'', dataset:{}}
};
vm.createContext(c);
vm.runInContext(source.slice(start,end),c);
c.renderMoveList();
assert.equal(elements.recordPage.textContent,'113/113');
assert.equal(elements.recordNext.disabled,true);
assert.match(elements.moveList.innerHTML,/225/);
// Every move is reachable without a scrolling or clipped record container.
const reachable = new Set();
for(let p=0;p<113;p++) {
  vm.runInContext('recordPage='+p,c); c.renderMoveList();
  for(const m of elements.moveList.innerHTML.matchAll(/<small>(\d+)<\/small>/g)) reachable.add(+m[1]);
}
assert.equal(reachable.size,225);
assert.equal(Math.min(...reachable),1);
assert.equal(Math.max(...reachable),225);
c.document.documentElement.clientWidth=1366;
vm.runInContext('recordPage=-1',c); c.renderMoveList();
assert.equal(elements.recordPage.textContent,'57/57');
c.state.history=[]; c.renderMoveList();
assert.equal(elements.recordPage.textContent,'1/1');
assert.equal(elements.recordPrev.disabled,true);
assert.equal(elements.recordNext.disabled,true);
console.log('PASS: all 225 moves reachable on phone and desktop; last page, resize and empty history');
