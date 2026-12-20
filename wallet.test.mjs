import test from 'node:test'
import assert from 'node:assert/strict'
import {pair,endPairing} from './wallet.mjs'

test('QR pairing requests Ethereum and Sepolia, clears stale sessions and disconnects',async()=>{
  await assert.rejects(pair(''),/configuration/)
  globalThis.location = new URL('https://example.org')
  const calls=[]
  const provider={
    session:{},
    async connect(){calls.push('connect');this.session={}},
    async disconnect(){calls.push('disconnect');this.session=null}
  }
  const init=async options=>{
    assert.equal(options.showQrModal,true)
    assert.deepEqual(options.optionalChains,[1,11155111])
    assert.equal(options.metadata.url,location.origin)
    return provider
  }
  assert.equal(await pair('a'.repeat(32),async()=>({EthereumProvider:{init}})),provider)
  await endPairing()
  assert.deepEqual(calls,['disconnect','connect','disconnect'])
})
