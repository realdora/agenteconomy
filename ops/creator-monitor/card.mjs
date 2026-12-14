// Public address fingerprints come from the owner's list, never from the website.
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {readFileSync} from 'node:fs'
import path from 'node:path'

const expected=JSON.parse(readFileSync(new URL('./approved.sha256.json',import.meta.url)))
export const pairs=['', 'Wallet','USDC','USDT',...['USDC','USDT'].flatMap(asset=>Object.keys(expected[asset]).map(n=>asset+' / '+n))]
export const kinds=['missing','options','display','copy','qr','locked','unavailable','dashboard','runner']
export const codes=kinds.flatMap(k=>pairs.map((_,i)=>k+'-'+i))

export function verify(condition, kind, pair = '') {
  if(!condition)throw Object.assign(Error(kind),{code:kind+'-'+pairs.indexOf(pair)})
}
function sha(text){
  return typeof text==='string'?createHash('sha256').update(text).digest('hex'):''
}
export function compare(actual, digest, kind, pair) {
  verify(actual.length===1 && sha(actual[0])===digest, kind, pair)
}
function decode(files){
  const stdout=execFileSync('/usr/bin/swift',[fileURLToPath(new URL('decode.swift',import.meta.url)), ...files],{
    timeout:75000,encoding:'utf8',stdio:['ignore','pipe','pipe'],maxBuffer:65536
  })
  return JSON.parse(stdout)
}
export async function inspectCard(page,writes,tmp){
  const approved=expected
  const modal=page.locator('#creator')
  verify(await modal.isVisible(),'missing')

  const target = s => modal.locator(s)
  const shots = []
  async function check(pair, expected) {
    verify(!await target('#locked').isVisible(), 'locked', pair)
    const address = target('#destination')
    verify(await address.isVisible() && sha(await address.innerText()) === expected &&
      sha(await address.textContent()) === expected, 'display', pair)
    const file = path.join(tmp, String(shots.length)+'.png')
    await target('#scan').screenshot({path:file, animations:'disabled'})
    shots.push({file, pair, expected})
    verify(writes.length === 0, 'copy', pair)
    await target('#copy-address').click()
    await page.waitForTimeout(100)
    compare(writes.splice(0),expected,'copy',pair)
    verify(sha(await address.innerText()) === expected, 'display',pair)
  }
  verify(await target('[data-coin]').count() === 2, 'options')
  for (const asset of ['USDC','USDT']) {
    const coin = target('[data-coin="'+asset+'"]')
    await coin.click()
    verify(await coin.getAttribute('aria-pressed') === 'true' && (await coin.innerText()).trim() === asset,'options',asset)
    await target('#chain').click()
    const options = target('#network-options [role="option"]')
    await options.first().waitFor()
    const standard = {Ethereum:'ERC-20',Solana:'SPL',Tron:'TRC-20','BNB Smart Chain':'BEP-20'}
    const names = (await options.allTextContents()).map(s => s.trim()).sort()
    const labels = Object.keys(approved[asset]).map(n => n+(standard[n]||'')).sort()
    verify(JSON.stringify(names) === JSON.stringify(labels), 'options',asset)
    for (const [net, expected] of Object.entries(approved[asset])) {
      const pair = asset+' / '+net
      if (!await options.first().isVisible()) await target('#chain').click()
      await options.filter({hasText:net}).click()
      verify(await target('#net-choice').innerText() === net &&
        (await target('#receiving').textContent()).includes(asset+' on '+net) &&
        await coin.getAttribute('aria-pressed') === 'true','options',pair)
      await check(pair,expected)
    }
  }
  await target('#other').click()
  verify(await target('#support-title').innerText() === 'Wallet', 'options','Wallet')
  await check('Wallet',approved.Wallet)
  const results = decode(shots.map(s => s.file))
  verify(results.length === 11 && shots.length === 11, 'qr')
  results.forEach((value,i) => compare(value,shots[i].expected,'qr',shots[i].pair))
  verify(writes.length === 0, 'copy')
  return shots.length
}
