import {expired} from './api/meeting.mjs'
import assert from 'node:assert/strict'
assert(!expired(new Date(0),604799999))
assert(expired(new Date(0),604800000))
const fields={},el=id=>fields[id]??={}
globalThis.window={}
globalThis.document={getElementById:el}
let sent
Object.defineProperty(navigator,'share',{value:data=>sent=data})
await import('./public/app.js')
el('transcript').textContent='Secret transcript'
el('notes').value='Approved text'
await el('share').onclick()
assert.equal(sent,undefined)
el('review').checked=true
await el('share').onclick()
assert.deepEqual(sent,{title:'Class notes',text:'Approved text'})
el('notes').oninput()
assert.equal(el('review').checked,false)
console.log('Review, notes-only payload, edit reset and expiry passed')
