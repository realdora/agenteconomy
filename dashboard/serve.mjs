// Serve just the built preview on loopback, including the site's clean URLs.
import {createServer} from 'node:http'
import {readFile,readdir} from 'node:fs/promises'
import {extname} from 'node:path'

const dist=new URL('./dist/',import.meta.url)
const types={'.js':'text/javascript; charset=utf-8','.html':'text/html; charset=utf-8','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.svg':'image/svg+xml','.txt':'text/plain'}
const routes=new Map()
for(const path of ['', 'assets/', 'fonts/']){
  for(const entry of await readdir(new URL(path,dist),{withFileTypes:true})){
    const name=entry.name, type=types[extname(name)]
    if(!entry.isFile()||!type||name==='vercel.json')continue
    const resource={file:new URL(path+name,dist),type}
    routes.set('/'+path+name,resource)
    if(!path&&name.endsWith('.html'))routes.set(name==='index.html'?'/':'/'+name.slice(0,-5),resource)
  }
}
const server=createServer(async (req,res)=>{
  if(!['GET','HEAD'].includes(req.method))return res.writeHead(405).end()
  const route=routes.get(req.url.split('?')[0])
  if(!route)return res.writeHead(404).end()
  try{
    const body=await readFile(route.file)
    res.writeHead(200,{'Content-Type':route.type,'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'})
    res.end(req.method==='HEAD'?null:body)
  }catch{res.writeHead(404).end()}
})
server.listen(8080,'127.0.0.1',()=>console.log('Preview at http://127.0.0.1:8080/'))
