// Read-only range checks. Keep the same standalone verifier for local and SSH runs.
import {realpathSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {isDeepStrictEqual} from 'node:util'
import {archiveProof} from './verification-20261214/archive-proof.mjs'
import {validDay} from '../../scripts/dune/x402-contract.mjs'
import {addDays} from '../../scripts/coverage/lib.mjs'

export function checkPair(r2,mini,from,through,{proofs=false,repo}={}){
  if(!validDay(from)||!validDay(through)||from<'2026-12-13'||through<from)
    throw Error('Require an inclusive UTC interval starting on or after 2026-12-13')
  if(realpathSync(r2)===realpathSync(mini))throw Error('Require two separate archive locations')
  const result={from,through,matched:0,errors:[],mode:proofs?'prior-mini-proofs':'two-trees'}
  for(let date=from;date<=through;date=addDays(date,1)){
    const pair=[]
    for(const [name,path] of [['R2',r2],['Mini',mini]]){
      try{
        const proof=name==='Mini' && proofs
          ? JSON.parse(readFileSync(join(path,'mini-'+date+'.json')))
          : archiveProof(date,path,repo)
        pair.push(proof)
      }catch(error){result.errors.push({date,name,reason:error.message.slice(0,160)})}
    }
    if(pair.length!==2)continue
    if(isDeepStrictEqual(pair[0],pair[1]))result.matched++
    else result.errors.push({date,reason:'Manifest or verified feed digests differ'})
  }
  return result
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const [r2,mini,from,through,...flags]=process.argv.slice(2)
  const result=checkPair(r2,mini,from,through,{proofs:flags.includes('--proofs'),repo:flags.includes('--git')?'.':undefined})
  console.log(JSON.stringify(result,null,2))
  if(result.errors.length)process.exitCode=1
}
