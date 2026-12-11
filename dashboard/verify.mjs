// Run after node dashboard/build.mjs. Uses the same feed snapshots as the build.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { Script } from 'node:vm'

const local = f => new URL('./'+f, import.meta.url)
const read = f => readFileSync(local(f), 'utf8')
const files = readdirSync(local('dist/')).filter(name=>name.endsWith('.html'))
assert.equal(files.length,14)
const pages = new Map(files.map(f=>[f==='index.html'?'/':'/'+f.slice(0,-5),read('dist/'+f)]))
for (const [url,html] of pages) {
  const content = html.split('<body>')[1].split('<script>')[0]
  assert.doesNotMatch(content,/\b(NaN|undefined|Invalid Date)\b/,url)
  assert.equal((content.match(/aria-current="page"/g)||[]).length,1,url)
  for(const [,path] of content.matchAll(/href="(\/[^"]*|#[^"]*)"/g)){
    const [page,fragment]=path.split('#')
    if(page.endsWith('.json')){ assert.ok(existsSync(local('dist'+page)),page);continue }
    const target=pages.get(page||url)
    assert.ok(target,url+' links to missing page '+page)
    if(fragment)assert.ok(target.includes('id="'+fragment+'"'),url+' links to missing section '+path)
  }
  for(const [,asset] of html.matchAll(/(?:srcset="|src="|href="|url\(["']?)(\/(?:fonts|assets)\/[^"')\s]+)/g)) {
    assert.ok(existsSync(local('dist'+asset)),asset)
  }
  for(const [,script] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))new Script(script,{filename:url})
}
const overview=pages.get('/')
const totals=[...overview.matchAll(/data-total="(\d+)"/g)].map(m=>Number(m[1]))
assert.equal(totals.length,7)
assert.equal(totals.reduce((a,b)=>a+b,0),Number(overview.match(/id="bignum" data-v="(\d+)"/)[1]))
for(const key of ['data','web-sources','monthly-reports','tempo-data','coverage-extensions']){
  if(existsSync(local('data/'+key+'.json'))) assert.equal(read('dist/'+key+'.json'),read('data/'+key+'.json'), key)
}
console.log('Verified '+pages.size+' pages, internal links, assets, scripts, protocol totals and feed copies.')
