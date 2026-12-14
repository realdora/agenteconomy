-- Target five unreturned batches and six successful controls in the same interval.
-- Retain USDC amounts by account index, no account addresses or free text.
SELECT id, block_slot, block_time, success,
       signer = 'CjNFTjvBhbJJd2B5ePPMHRLx1ELZpa8dwQgGL727eKww' AS payer_match,
       transform(filter(pre_token_balances, b -> b.mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'),
           b -> concat(CAST(array_position(account_keys, b.account) - 1 AS varchar), '=',
                       CAST(CAST(b.amount * 1000000 AS decimal(38,0)) AS varchar))) AS pre_usdc,
       transform(filter(post_token_balances, b -> b.mint = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'),
           b -> concat(CAST(array_position(account_keys, b.account) - 1 AS varchar), '=',
                       CAST(CAST(b.amount * 1000000 AS decimal(38,0)) AS varchar))) AS post_usdc
FROM solana.transactions
WHERE block_date = DATE '2026-12-05'
  AND block_slot IN (477839180,477837875,477837871,477837851,477837842,477820054,477820048,477811814,477811804,477797954,477797947)
  AND id IN (
    '3oDhZ3Y3kYDUnt8Ksn1mVfuAVsU7QbB6jVJ122ZPQrUo2Q2UpsXQ5WZcpQa999UcS8aS2gHJCZrVB3e8qCT7C4sq',
    '3NuDsjoVJZL3ArERu2f7TsaBJ7P4o6X6gBJyKnWjDdVicUSj5yS4QozbsP4EuubUrXHcmuVHZWNtLdZBSW3tTuVe',
    '3DmZFenKvTaba9iMMN4xeMqKFcLoNUSSoB1qbLYusVWmZyeomar8rytto9NQWQGknH5TawaWMRU6CbZJSUiTtV8A',
    '3XU4ouFrJdqeKhfKXRUNYQPzvaW7Vh87wtvuELAiAxS9LTFVracU9G41b59RGgDGxCJRRVQS7gpF6Ds7re1wuEgb',
    '3SXdwt2QfTmfwt8ZL1K3f91AUQaWUUuqTmojnkK8cEoQVSSBAKkvFpmUyimbr6AM7sx9awgm64Mo3bKVrprkVdmH',
    '62rFQnSTKxa7vBy3xqRh6HwkFKTWRz65uk5ejHM7i9xqyy37MJjAwTXYhpy556q6WxHuk3m5zD4GR7mLvUuR3hDW',
    '3EcKzQ2Zi7cc7BV3txq9ZDsfqqKvxKZE6HpFfDmGJY15ajbeMau5GH8yGC48j2y67BooM8Yt1fMXuU4umKf6fMju',
    '5XQYumHyWXL5E3no1DitZEo9JWMAyQCQju4w8WyAvoLHhYbodPJUex4nYk4NPkJTMnYiXchquC3aCRPKXP264CGk',
    '3rUSyWzE7sy3oDgCU3CNCa5Nd9wB6pWoJrp1xq1RHTEUB9uQm8dStg6JffXQrmCWLjGdkSqcD3rvo3QyzvreiiPt',
    '2PiEGc23MvvTTNQ2hbNz8k4QGiwDFKPQC66ocZvwyFT91vSaY2PKPSSsi6PAaoLqnmUgi82oGhkbSa933cLm6SiS',
    '5rAsUQBLMKPkJjrcdjehawCFKebe3D6P1ftmB1wcJYg1cDt22YdNmeCS8akAAWUWpaa671pG6nHpfHq3xMXNDBYq'
  )
ORDER BY block_slot, id
