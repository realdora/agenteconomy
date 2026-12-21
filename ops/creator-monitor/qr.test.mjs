import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {prepareZXingModule,writeBarcode} from 'zxing-wasm/writer'
import {decodeQr} from './qr.mjs'
import {compare} from './card.mjs'

test('real PNG decoding works offline and checks the exact payload',async t=>{
  t.mock.method(globalThis,'fetch',()=>assert.fail('unexpected network request'))
  const wasm=new URL(import.meta.resolve('zxing-wasm/writer/zxing_writer.wasm'))
  prepareZXingModule({overrides:{wasmBinary:readFileSync(wasm)}})
  const expected='example-destination'
  const digest=createHash('sha256').update(expected).digest('hex')
  for(const value of [expected,expected+' ',expected+'-other']){
    const {image}=await writeBarcode(value,{format:'QRCode',scale:5})
    const actual=await decodeQr(new Uint8Array(await image.arrayBuffer()))
    assert.deepEqual(actual,[value])
    if(value===expected)compare(actual,digest,'qr','Wallet')
    else assert.throws(()=>compare(actual,digest,'qr','Wallet'),{code:'qr-1'})
  }
})
