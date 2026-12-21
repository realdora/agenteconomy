import {readFileSync} from 'node:fs'
import {prepareZXingModule,readBarcodes} from 'zxing-wasm/reader'

// Use the integrity-locked local reader. No CDN or online QR service.
const wasm=new URL(import.meta.resolve('zxing-wasm/reader/zxing_reader.wasm'))
prepareZXingModule({overrides:{wasmBinary:readFileSync(wasm)}})

export async function decodeQr(png){
  // Return every result so compare() rejects ambiguous images as well as blanks.
  const symbols=await readBarcodes(png,{formats:['QRCode'],maxNumberOfSymbols:2,returnErrors:true})
  return symbols.map(({isValid,bytes,text})=>
    isValid && Buffer.from(bytes).equals(Buffer.from(text,'utf8')) ? text : null)
}
