// Cifrado de la Clave Tributaria (y de API keys de proveedores SII) con
// AES-256-GCM. La llave maestra sale de SII_ENCRYPTION_KEY (hex de 32 bytes);
// si no está definida, se autogenera y se guarda en data/.encryption_key —
// eso SOLO sirve para desarrollo: en Railway, SII_ENCRYPTION_KEY debe estar
// fijada como variable de entorno (si se pierde, no se puede volver a
// descifrar lo ya guardado).

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const KEY_FILE = path.join(__dirname, '..', 'data', '.encryption_key');

function loadOrCreateKey() {
  if (process.env.SII_ENCRYPTION_KEY) {
    const hex = process.env.SII_ENCRYPTION_KEY.trim();
    if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
      throw new Error('SII_ENCRYPTION_KEY debe ser un hex de 64 caracteres (32 bytes). Genera uno con: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
    }
    return Buffer.from(hex, 'hex');
  }
  if (fs.existsSync(KEY_FILE)) {
    return Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex');
  }
  const key = crypto.randomBytes(32);
  fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
  fs.writeFileSync(KEY_FILE, key.toString('hex'), { mode: 0o600 });
  console.warn('[crypto] SII_ENCRYPTION_KEY no estaba definida — se autogeneró una llave en data/.encryption_key. Esto sólo es apto para desarrollo local.');
  return key;
}

let cachedKey = null;
function getKey() {
  if (!cachedKey) cachedKey = loadOrCreateKey();
  return cachedKey;
}

function encrypt(plainText) {
  if (plainText == null || plainText === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(plainText), 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Formato almacenado: iv.authTag.ciphertext, todo en base64, separado por ":"
  return [iv.toString('base64'), authTag.toString('base64'), encrypted.toString('base64')].join(':');
}

function decrypt(stored) {
  if (!stored) return null;
  const [ivB64, tagB64, dataB64] = stored.split(':');
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('Formato cifrado inválido');
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const data = Buffer.from(dataB64, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

module.exports = { encrypt, decrypt };
