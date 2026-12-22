import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';
import { Pool } from 'pg';

const envPath = path.resolve('.env.local');
const envContent = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
const dbUrlMatch = envContent.match(/DATABASE_URL=(.+)/);
const databaseUrl = process.env.DATABASE_URL || (dbUrlMatch ? dbUrlMatch[1].trim() : '');

if (!databaseUrl) {
  console.error('Missing DATABASE_URL');
  process.exit(1);
}

const backupDir = path.resolve('backups');
fs.mkdirSync(backupDir, { recursive: true });

const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const rawFile = path.join(backupDir, `lead_soft_${timestamp}.sql`);
const encKey = process.env.BACKUP_ENCRYPTION_KEY;
const retentionDays = parseInt(process.env.BACKUP_RETENTION_DAYS || '14', 10);

const pool = new Pool({ connectionString: databaseUrl });

async function runBackup() {
  let finalFile = rawFile;
  let encrypted = false;

  try {
    execSync(`pg_dump "${databaseUrl}" -f "${rawFile}"`, { stdio: 'inherit' });

    if (encKey && encKey.length >= 32) {
      const iv = crypto.randomBytes(12);
      const key = crypto.createHash('sha256').update(encKey).digest();
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const data = fs.readFileSync(rawFile);
      const encryptedData = Buffer.concat([cipher.update(data), cipher.final()]);
      const tag = cipher.getAuthTag();
      finalFile = `${rawFile}.enc`;
      fs.writeFileSync(finalFile, Buffer.concat([iv, tag, encryptedData]));
      fs.unlinkSync(rawFile);
      encrypted = true;
    }

    const stats = fs.statSync(finalFile);
    await pool.query(
      `INSERT INTO system_backups (file_name, size_bytes, status, encrypted, notes)
       VALUES ($1, $2, 'success', $3, 'Automated backup completed')`,
      [path.basename(finalFile), stats.size, encrypted]
    );

    // Retention cleanup
    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    for (const f of fs.readdirSync(backupDir)) {
      const fp = path.join(backupDir, f);
      if (fs.statSync(fp).mtimeMs < cutoff) {
        fs.unlinkSync(fp);
      }
    }

    console.log(`Backup succeeded: ${path.basename(finalFile)} (${stats.size} bytes)`);
  } catch (err) {
    await pool.query(
      `INSERT INTO system_backups (file_name, size_bytes, status, encrypted, notes)
       VALUES ($1, 0, 'failed', false, $2)`,
      [path.basename(finalFile), String(err.message || err).slice(0, 500)]
    );
    console.error('Backup failed:', err);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

runBackup();
