import {writeFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {chartTools} from './chart-tools.mjs'

// Permanent public identifiers. Keep the same URL as the observation window rolls.
const ids={
  'Daily x402 activity':'activity','Activity by facilitator':'facilitators',
  'x402 by month':'x402-monthly','Olas transactions per week':'olas',
  'ACP V2 completions per day':'acp-v2','Legacy ACP memos per day':'acp-legacy',
  'ERC-8004 registrations per day':'erc8004','Tempo MPP events per day':'tempo',
  'Base agentic transactions per day':'base','Masumi transactions per week':'masumi',
  'Domains by standard':'standards','OpenRouter tokens per day':'inference'
}
const emitted=new Set()
const themes=['light','dark'].map(theme=>{
  const svg=readFileSync(new URL('./assets/transfer-'+theme+'-static.svg',import.meta.url),'utf8')
  return {logo:svg.slice(svg.indexOf('<g '),svg.lastIndexOf('</svg>')),tools:chartTools(()=>theme==='dark')}
})
export function publishFigures(out,{title,data,stack,config,ranges,fields,byDay}){
  const key=ids[title]
  if(!key||!data.length||emitted.has(key))return key
  emitted.add(key)
  for(const {tools,logo} of themes)
    for(const range of ranges?.length?ranges:['ALL'])
      for(const field of fields||[{field:'v'}])
        for(const unit of byDay?['Daily','Weekly','Monthly']:[undefined])
          for(const [style,scale] of stack?[['bars','count'],['bars','share']]:[['bars','count'],['line','count']]){
            const mode={field:field.field,range,style,scale}
            const {s}=tools.view({data,title,stack,config,mode,unit,field:field.label})
            const file=tools.filename(key,mode,unit)
            if(!/^[a-z0-9-]+\.svg$/.test(file))throw Error('Unknown figure path')
            writeFileSync(join(out,'assets',file),tools.figure(s,logo))
          }
  return key
}
