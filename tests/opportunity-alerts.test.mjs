import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzeCandidate, isAllowedPushEndpoint } from '../src/lib/opportunity-analysis.ts'

const now = Date.now()
const rule = { targetPrice: 1.2, stopPrice: .9, roundTripCostPct: 1.5, minNetTargetPct: 3, minLiquidity: 500000, minVolume24h: 100000, minMomentum5m: 1 }
const observation = { mint:'So11111111111111111111111111111111111111112', pair:'exact-pair', symbol:'TEST', price:1, liquidity:1000000, volume24h:200000, momentum5m:2, retrievedAt:new Date(now).toISOString(), provider:'Test fixture only' }

test('qualifies only as a target scenario, not an expected profit forecast',()=>{
  const result=analyzeCandidate(rule,observation,now)
  assert.equal(result.qualifies,true)
  assert.ok(Math.abs(result.netTargetPct-18.5)<1e-9)
  assert.match(result.reason,/Research candidate only/)
})
for (const [name,patch] of [
  ['missing liquidity',{liquidity:null}],['missing volume',{volume24h:null}],
  ['missing momentum',{momentum5m:null}],['stale retrieval',{retrievedAt:new Date(now-61000).toISOString()}],
  ['future retrieval',{retrievedAt:new Date(now+10000).toISOString()}],['invalid price',{price:NaN}],
  ['insufficient liquidity',{liquidity:100}],['insufficient volume',{volume24h:0}],
  ['negative momentum',{momentum5m:-1}],['target already passed',{price:1.3}],['stop breached',{price:.8}],
]) test(`does not emit positive candidate for ${name}`,()=>assert.equal(analyzeCandidate(rule,{...observation,...patch},now).qualifies,false))
test('costs can invalidate a target',()=>assert.equal(analyzeCandidate({...rule,roundTripCostPct:19},observation,now).qualifies,false))
test('push endpoints reject internal hosts, injected credentials and lookalike domains',()=>{
  for(const url of ['http://fcm.googleapis.com/x','https://127.0.0.1/x','https://fcm.googleapis.com.evil.example/x','https://user:pass@fcm.googleapis.com/x','https://fcm.googleapis.com:8443/x','not-a-url'])
    assert.equal(isAllowedPushEndpoint(url),false,url)
  assert.equal(isAllowedPushEndpoint('https://fcm.googleapis.com/fcm/send/example'),true)
  assert.equal(isAllowedPushEndpoint('https://web.push.apple.com/example'),true)
  assert.equal(isAllowedPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/example'),true)
})
