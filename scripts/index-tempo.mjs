#!/usr/bin/env node
// Re-scan both Tempo channel contracts at one pinned mainnet head.
import {createPublicClient, http, decodeEventLog, toHex} from 'viem'
import {existsSync, readFileSync, writeFileSync, renameSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {tempoScan,tempoDays} from './quality/tempo.mjs'
import {contract,reserve,emitters,firstBlock,utc,dualCoverage} from './quality/tempo-contracts.mjs'

const batch = 99_999n
// Audited mainnet overlap. A nonempty but truncated Reserve response cannot
// pass on the first migration just because the old Stream count matches.
const checkpoint = 56_003_964n
const expected = {[contract]:48681,[reserve]:521228}
const streamAbi = [
  { type: "event", name: "ChannelOpened", inputs: [
    { name: "channelId", type: "bytes32", indexed: true }, { name: "payer", type: "address", indexed: true }, { name: "payee", type: "address", indexed: true },
    { name: "token", type: "address" }, { name: "authorizedSigner", type: "address" }, { name: "salt", type: "bytes32" }, { name: "deposit", type: "uint256" } ] },
  { type: "event", name: "Settled", inputs: [
    { name: "channelId", type: "bytes32", indexed: true }, { name: "payer", type: "address", indexed: true }, { name: "payee", type: "address", indexed: true },
    { name: "cumulativeAmount", type: "uint256" }, { name: "deltaPaid", type: "uint256" }, { name: "newSettled", type: "uint256" } ] },
  { type: "event", name: "TopUp", inputs: [
    { name: "channelId", type: "bytes32", indexed: true }, { name: "payer", type: "address", indexed: true }, { name: "payee", type: "address", indexed: true },
    { name: "additionalDeposit", type: "uint256" }, { name: "newDeposit", type: "uint256" } ] },
  { type: "event", name: "CloseRequested", inputs: [
    { name: "channelId", type: "bytes32", indexed: true }, { name: "payer", type: "address", indexed: true }, { name: "payee", type: "address", indexed: true }, { name: "closeGraceEnd", type: "uint256" } ] },
  { type: "event", name: "ChannelClosed", inputs: [
    { name: "channelId", type: "bytes32", indexed: true }, { name: "payer", type: "address", indexed: true }, { name: "payee", type: "address", indexed: true },
    { name: "settledToPayee", type: "uint256" }, { name: "refundedToPayer", type: "uint256" } ] },
  { type: "event", name: "CloseRequestCancelled", inputs: [
    { name: "channelId", type: "bytes32", indexed: true }, { name: "payer", type: "address", indexed: true }, { name: "payee", type: "address", indexed: true } ] },
  { type: "event", name: "ChannelExpired", inputs: [
    { name: "channelId", type: "bytes32", indexed: true }, { name: "payer", type: "address", indexed: true }, { name: "payee", type: "address", indexed: true } ] },
];

// wevm/mppx@0.24.2 src/tempo/session/precompile/escrow.abi.ts
// The reserve uses uint96 for money and adds two fields to ChannelOpened.
const reserveAbi = streamAbi.filter(e => e.name !== 'ChannelExpired').map(e => ({
  ...e, inputs:e.inputs.flatMap(input => {
    if (e.name === 'ChannelOpened' && input.name === 'token')
      return [{name:'operator',type:'address'},input]
    if (input.name === 'deposit')
      return [{name:'expiringNonceHash',type:'bytes32'},{...input,type:'uint96'}]
    return [input.type === 'uint256' && input.name !== 'closeGraceEnd' ? {...input,type:'uint96'} : input]
  })
}))
reserveAbi.push({type:'event',name:'OpeningCommitmentRecorded',inputs:[
  {name:'channelId',type:'bytes32',indexed:true},{name:'signer',type:'address',indexed:true},
  {name:'commitment',type:'bytes32'}
]})

const quantity = x => typeof x === 'string' && /^0x[0-9a-f]+$/i.test(x)
const word = x => typeof x === 'string' && /^0x[0-9a-f]{64}$/i.test(x)
export function decodeLog(raw) {
  const {topics,data,transactionHash,blockNumber,blockTimestamp,logIndex} = raw
  const address = raw.address?.toLowerCase()
  if (!emitters.includes(address) || !word(transactionHash) || raw.removed !== false ||
      ![blockNumber,blockTimestamp,logIndex].every(quantity) ||
      !Array.isArray(topics) || !topics.every(word)) throw Error('Invalid raw Tempo log')
  const abi = address === contract ? streamAbi : reserveAbi
  const {eventName,args} = decodeEventLog({abi,data,topics,strict:true})
  const inputs = abi.find(e=>e.name===eventName).inputs
  if (topics.length !== inputs.filter(i=>i.indexed).length+1 ||
      data.length !== 2 + 64 * inputs.filter(i=>!i.indexed).length)
    throw Error('Invalid Tempo event layout')
  return {address,eventName,args,blockNumber:BigInt(blockNumber),logIndex:Number(logIndex),
    timestamp:Number(blockTimestamp),transactionHash:transactionHash.toLowerCase()}
}

// Request unfiltered topics. A new ABI must not be silently filtered out.
export async function getLogsRange(client,from,to) {
  try {
    return await client.request({method:'eth_getLogs',params:[{
      address:emitters,fromBlock:toHex(from),toBlock:toHex(to)
    }]})
  } catch (e) {
    if (to<=from || !/too many (results|logs)|range too (large|wide)|response size|query returned more/i.test(e.message)) throw e
    const mid = from+(to-from)/2n
    return [...await getLogsRange(client,from,mid),...await getLogsRange(client,mid+1n,to)]
  }
}

function bucket() {
  return {events:0,reserveEvents:0,payers:new Set(),payees:new Set(),byType:{}}
}
function record(group,ev) {
  group.events++
  if (ev.address===reserve) group.reserveEvents++
  group.payers.add(ev.args.payer.toLowerCase())
  group.payees.add(ev.args.payee.toLowerCase())
  group.byType[ev.eventName]=(group.byType[ev.eventName]||0)+1
}

export async function collectTempo(client,previous,clock=Date.now) {
  const head = await client.getBlockNumber()
  const block = await client.getBlock({blockNumber:head})
  if (block.number !== head) throw Error('Invalid Tempo head block')
  const headTs = Number(block.timestamp)
  const scan = tempoScan(firstBlock,head,await client.getChainId(),headTs,clock()/1000,
    [...streamAbi,...reserveAbi].map(e=>e.name))
  if (!word(block.hash)) throw Error('Missing Tempo head hash')
  const prior = BigInt(previous?.coverage?.headBlock ?? 0)
  if (prior===head && previous?.coverage?.headHash && previous.coverage.headHash!==block.hash)
    throw Error('Tempo history changed at previous head')
  if (prior>head) throw Error('Tempo head regressed')
  const audited = {[contract]:0,[reserve]:0}
  const prefix = {[contract]:0,[reserve]:0}
  const all=bucket(), days=new Map(), seen=new Set()
  // Do not sum daily unique counts. A channel can be used on multiple days.
  const active=new Set(), end=headTs-headTs%86400, start=end-7*86400
  let lastTs=0, lastBlock=0n, earliest, commitments=0
  for (let from=firstBlock;from<=head;from+=batch) {
    const to=from+batch-1n>head ? head : from+batch-1n
    const logs=(await getLogsRange(client,from,to)).map(decodeLog)
    logs.sort((a,b)=>Number(a.blockNumber-b.blockNumber) || a.logIndex-b.logIndex)
    const activity=[]
    for (const ev of logs) {
      const {blockNumber:b,timestamp:ts,logIndex:i}=ev
      const key=ev.transactionHash+'/'+i
      if (b<from || b>to || !Number.isSafeInteger(i) || i<0 || seen.has(key) ||
          !Number.isSafeInteger(ts) || ts<=0 || ts>headTs || ts<lastTs ||
          (b===lastBlock && ts!==lastTs) || (b===head && ts!==headTs))
        throw Error('Inconsistent Tempo log '+key)
      seen.add(key)
      lastBlock=b
      lastTs=ts
      if (ev.eventName==='OpeningCommitmentRecorded') { commitments++; continue }
      earliest ??= ts
      activity.push(ev)
      if (b<=checkpoint) audited[ev.address]++
      if (b<=prior) prefix[ev.address]++
      if (ts>=start && ts<end) active.add(ev.address+'/'+ev.args.channelId)
      const day=utc(ts)
      if (!days.has(day)) days.set(day,bucket())
      record(days.get(day),ev)
      record(all,ev)
    }
    scan.accept(from,to,activity)
  }
  const coverage={...scan.finish(earliest),headHash:block.hash,excludedCommitments:commitments,activeChannels7d:active.size}
  if (head>=checkpoint && emitters.some(a=>audited[a]!==expected[a]))
    throw Error('Tempo checkpoint mismatch at block '+checkpoint)
  if (previous) {
    const old=previous.coverage
    const matches=dualCoverage(previous)
      ? emitters.every(a=>prefix[a]===old.emitters[a])
      : old?.contract===contract && old.chain===4217 && old.firstBlock===String(firstBlock) &&
        old.logs===previous.totalEvents && prefix[contract]===old.logs
    if (!matches) throw Error('Tempo history changed through previous head')
  }
  const daily=Array.from(days,([day,v])=>({day,events:v.events,reserveEvents:v.reserveEvents,
    payers:v.payers.size,payees:v.payees.size,byType:v.byType}))
  return {updatedAt:new Date(clock()).toISOString(),totalEvents:all.events,uniquePayers:all.payers.size,
    uniquePayees:all.payees.size,byType:all.byType,daily,coverage}
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const out=process.argv[2] || 'public/tempo-data.json'
  const client=createPublicClient({transport:http('https://rpc.tempo.xyz',{timeout:30000,retryCount:5,retryDelay:300})})
  const summary=await collectTempo(client,existsSync(out)?JSON.parse(readFileSync(out,'utf8')):null)
  const pinned=await client.getBlock({blockNumber:BigInt(summary.coverage.headBlock)})
  if (!pinned.hash || pinned.hash!==summary.coverage.headHash) throw Error('Tempo head changed during scan')
  const issues=[]
  if (BigInt(summary.coverage.headBlock)<checkpoint ||
      !tempoDays({...summary,daily:summary.daily.slice(-90)},summary,utc(summary.coverage.headTs),issues).length)
    throw Error('Tempo publication blocked: '+issues.join(', '))
  const pending=out+'.'+process.pid+'.tmp'
  writeFileSync(pending,JSON.stringify(summary,null,2))
  renameSync(pending,out)
  console.error('Tempo channel events:',summary.coverage)
}
