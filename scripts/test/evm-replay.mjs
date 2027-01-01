// Local SQL harness only. Translate literals, time functions and VALUES aliases,
// not the WHERE clauses, registry joins, CASE expressions or grouping.
import { DatabaseSync } from 'node:sqlite'

function sqlite(sql,{start,end,rolling}) {
  return sql.replace(/0x[0-9A-Fa-f]{40}/g,a=>"'"+a.toLowerCase()+"'")
    .replace(/\(\s*VALUES(.*?)\)\s+(?:AS )?(?:t|added|additions)\(([_a-z, ]+)\)/gs,
      (_,values,columns)=>'(SELECT '+columns.split(',').map((c,i)=>'column'+(i+1)+' '+c.trim()).join(',')+
        ' FROM (VALUES'+values+'))')
    .replaceAll("CAST(date_trunc('day', block_time) AS DATE)","date_trunc('day', block_time)")
    .replaceAll("CAST('{{window_start}}' AS TIMESTAMP)","'"+start+"'")
    .replaceAll("{{window_start}}",start)
    .replaceAll("CAST(current_date AS TIMESTAMP)","'"+end+"'")
    .replaceAll("CAST(current_date AS VARCHAR)","'"+end+"'")
    .replaceAll("now() - interval '30' day","'"+rolling+"'")
    .replaceAll("TIMESTAMP '","'").replaceAll('count_if(','sum(')
}

export function replay(definitions,rows,{start='2026-12-01',end='2027-01-01',rolling='2026-12-02'}={}) {
  const db=new DatabaseSync(':memory:')
  try {
    db.function('date_trunc',(_,ts)=>ts.slice(0,10))
    db.function('to_hex',id=>Buffer.from(id).toString('hex'))
    db.exec(`ATTACH ':memory:' AS tokens; ATTACH ':memory:' AS evms; ATTACH ':memory:' AS tokens_solana;
      CREATE TABLE evms.transactions(block_time TEXT, blockchain TEXT, "from" TEXT, success INT);
      CREATE TABLE tokens.transfers(block_time TEXT, blockchain TEXT, tx_from TEXT, tx_hash TEXT,
        token_standard TEXT, contract_address TEXT, "from" TEXT, "to" TEXT, amount_raw INTEGER,
        amount_usd REAL, evt_index INTEGER);
      CREATE TABLE tokens_solana.transfers(block_time TEXT, tx_signer TEXT, tx_id TEXT, amount_usd REAL);`)
    const tx=db.prepare('INSERT INTO evms.transactions VALUES (?,?,?,?)')
    const leg=db.prepare('INSERT INTO tokens.transfers VALUES (?,?,?,?,?,?,?,?,?,?,?)')
    const sol=db.prepare('INSERT INTO tokens_solana.transfers VALUES (?,?,?,?)')
    const seen=new Set()
    for (const {time,chain,sender,hash,success=1,legs} of rows) {
      const key=chain+'/'+hash
      if (seen.has(key)) throw Error('Repeated input transaction '+key)
      seen.add(key)
      if (chain!=='solana') tx.run(time,chain,sender,success)
      // Reverted EVM transactions have no committed ERC20 event logs.
      if (!success) continue
      for (const [i,r] of legs.entries()) {
        if (chain==='solana') sol.run(time,sender,hash,r.usd??null)
        else leg.run(time,chain,sender,hash,r.standard,r.asset,r.from,r.to,r.raw,
          r.usd??null,r.index===undefined ? i : r.index)
      }
    }
    return Object.fromEntries(Object.entries(definitions).map(([name,sql])=>
      [name,db.prepare(sqlite(sql,{start,end,rolling})).all().map(row=>({...row}))]))
  } finally {db.close()}
}
