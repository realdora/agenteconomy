// Run from the checkout. No credentials, writes only to a new temporary directory.
import { readFileSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { preview } from './evm-review.mjs'

const read = f => JSON.parse(readFileSync(new URL(f,import.meta.url),'utf8'))
if (process.argv.length!==3) throw Error('Expected YYYY-MM-DD for a prospective review')
const {sql,review} = preview(process.argv[2],read('../../../public/data.json'),
  read('../baselines.json'),new Date().toISOString().slice(0,10))
const dir = mkdtempSync(join(tmpdir(),'ae-evm-review-'))
for (const [name,text] of Object.entries(sql)) writeFileSync(join(dir,name+'.sql'),text)
writeFileSync(join(dir,'review.json'),JSON.stringify(review,null,2)+'\n')
console.log(dir)
