const mysql = require('mysql2/promise')
const fs = require('node:fs')
const business = require('../src/booking-business')
const policies = require('../src/cancellation-policy')

async function migrate() {
  const db = await mysql.createConnection({
    ...JSON.parse(fs.readFileSync('.mysql/admin.json', 'utf8')),
    database: process.env.MYSQL_DATABASE
  })
  try {
    await business.init(db)
    await db.query("CREATE TABLE IF NOT EXISTS performance_applications(id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,request_id INT UNSIGNED NOT NULL,singer_id INT UNSIGNED NOT NULL,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE(request_id,singer_id))")
    const [withdrawKeys]=await db.query("SHOW COLUMNS FROM wallet_withdrawals LIKE 'submission_key'")
    if (!withdrawKeys.length) await db.query("ALTER TABLE wallet_withdrawals ADD submission_key VARCHAR(80), ADD UNIQUE KEY withdrawal_submission(singer_id,submission_key)")
    await db.query("INSERT IGNORE INTO wallet_entries(singer_id,request_id,kind,amount_cents) SELECT singer_id,request_id,'performance',net_cents FROM booking_assignments WHERE status='assigned'")
    const [fields] = await db.query('SHOW COLUMNS FROM custom_requests')
    const additions = {
      trade_no: 'VARCHAR(40) UNIQUE',
      payment_id: 'VARCHAR(64) UNIQUE',
      policy: 'JSON',
      submission_key: 'VARCHAR(80), ADD UNIQUE KEY submission(user_id,submission_key)'
    }
    for (const [name, definition] of Object.entries(additions)) {
      if (!fields.some(f => f.Field === name)) {
        await db.query('ALTER TABLE custom_requests ADD ' + name + ' ' + definition)
      }
    }
    await db.query("ALTER TABLE custom_requests MODIFY status VARCHAR(24) NOT NULL DEFAULT 'unpaid'")
    // Historical requests have no confirmed payment. Keep their contents and enable checkout.
    await db.execute("UPDATE custom_requests SET status=IF(status='open','unpaid',status),trade_no=CONCAT('CR', LEFT(REPLACE(UUID(),'-',''),28)), policy=? WHERE trade_no IS NULL", [JSON.stringify(await policies.current(db))])
  } finally {
    await db.end()
  }
}
migrate().catch(e => { console.error(e.message); process.exitCode = 1 })
