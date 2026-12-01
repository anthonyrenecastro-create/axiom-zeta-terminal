import test from 'node:test'
import assert from 'node:assert/strict'
import { createAccount, evaluateRisk, executePaperOrder } from '../src/components/terminal/tradingEngine.ts'
import { decodePublicKey, ownershipMessage, verifyOwnership } from '../src/components/terminal/walletProof.ts'
import { POST } from '../src/app/(frontend)/integrations/execution/route.ts'

const order = { side:'BUY', symbol:'ZETA', amount:8, price:0.0842, maxSlippage:0.004 }
test('clean account and successful paper fill', () => {
  const a = createAccount(100)
  assert.equal(a.cash,100); assert.equal(a.positions.length,0)
  const filled = executePaperOrder(a,order)
  assert.ok(filled.cash < 100); assert.equal(filled.ledger.length,1)
  assert.equal(filled.fees,filled.ledger[0].fee)
})
for (const [label, patch] of [['zero price',{price:0}],['NaN price',{price:NaN}],['negative slippage',{maxSlippage:-1}],['NaN slippage',{maxSlippage:NaN}],['oversized',{amount:11}],['unknown side',{side:'TRANSFER'}]]) {
  test(`rejects ${label} without mutating account`, () => {
    const account = createAccount(100)
    assert.equal(executePaperOrder(account,{...order,...patch}),account)
  })
}
test('pause, cumulative allocation, loss halt, and oversell enforced', () => {
  const a = createAccount(100)
  assert.equal(evaluateRisk({...a,paused:true},order).approved,false)
  const b = executePaperOrder(a,order)
  assert.equal(evaluateRisk(b,order).approved,false)
  assert.equal(evaluateRisk({...a,cash:97},order).approved,false)
  assert.equal(evaluateRisk(a,{...order,side:'SELL'}).approved,false)
})
test('partial sell preserves remaining holdings', () => {
  const a = executePaperOrder(createAccount(100), order)
  const b = executePaperOrder(a, {...order,side:'SELL',amount:3})
  assert.equal(b.ledger.length,2); assert.ok(b.cash > a.cash)
  assert.ok(b.positions[0].quantity < a.positions[0].quantity)
  assert.ok(b.positions[0].quantity > 0)
})
test('public keys and ownership message scope', () => {
  const address='So11111111111111111111111111111111111111112'
  assert.equal(decodePublicKey(address).length,32)
  assert.throws(() => decodePublicKey('fake'))
  assert.match(ownershipMessage('https://example.com',address,'nonce',0),/No login, transaction/)
})
test('valid Ed25519 proof accepted and tampered message rejected', async () => {
  const keys=await crypto.subtle.generateKey('Ed25519',true,['sign','verify'])
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw',keys.publicKey))
  const alphabet='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
  let n=BigInt('0x'+Buffer.from(pub).toString('hex')), address=''
  while(n){ address=alphabet[Number(n%58n)]+address; n/=58n }
  for(const b of pub){ if(b!==0) break; address='1'+address }
  const message=new TextEncoder().encode('ownership')
  const signature=new Uint8Array(await crypto.subtle.sign('Ed25519',keys.privateKey,message))
  assert.equal(await verifyOwnership(address,message,signature),true)
  assert.equal(await verifyOwnership(address,new TextEncoder().encode('changed'),signature),false)
})
test('server execution gate cannot be enabled by caller',async () => {
  const response=await POST()
  assert.equal(response.status,403)
  assert.equal((await response.json()).allowed,false)
})
