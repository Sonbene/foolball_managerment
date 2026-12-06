/**
 * Utils.gs
 * Security helpers (password hashing, HMAC tokens, validation),
 * ID generation, and response builders.
 */

const VALID_POSITIONS = ['GK', 'CB', 'LB/RB', 'CM', 'LM/RM', 'CAM', 'ST'];
const VALID_FEET = ['Trái', 'Phải', 'Hai chân'];
const VALID_ROLES = ['Admin', 'Member'];
const VALID_STATUSES = ['Active', 'Inactive'];
const VALID_FORMATIONS = ['2-3-1', '3-2-1', '2-1-2-1', '3-1-2'];
const RATING_CRITERIA = ['Speed', 'Shooting', 'Passing', 'Dribbling', 'Defending', 'Physical', 'Teamwork'];
const PBKDF_ITERATIONS = 1000;
const TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60; // 7 days

/**
 * Custom application error carrying HTTP-like status code.
 */
class AppError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'AppError';
    this.code = code || 400;
  }
}

/**
 * Throws AppError if condition is falsy.
 */
function assert_(condition, message, code) {
  if (!condition) {
    throw new AppError(message || 'Dữ liệu không hợp lệ.', code || 400);
  }
}

/**
 * Returns current ISO-8601 timestamp string.
 */
function nowIso_() {
  return new Date().toISOString();
}

/**
 * Generates a prefixed unique identifier.
 */
function generateId_(prefix) {
  const raw = Utilities.getUuid().replace(/-/g, '').slice(0, 10).toUpperCase();
  return `${prefix}-${raw}`;
}

/**
 * Converts a byte array from Utilities digests into lowercase hex string.
 */
function bytesToHex_(bytes) {
  return bytes
    .map(function (b) {
      const v = b < 0 ? b + 256 : b;
      return ('0' + v.toString(16)).slice(-2);
    })
    .join('');
}

/**
 * Constant-time string comparison to mitigate timing attacks.
 */
function safeCompare_(a, b) {
  const strA = String(a || '');
  const strB = String(b || '');
  if (strA.length !== strB.length) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < strA.length; i++) {
    diff |= strA.charCodeAt(i) ^ strB.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Generates a cryptographically strong random hex string.
 */
function randomHex_(bytesLength) {
  const seed = Utilities.getUuid() + ':' + Date.now() + ':' + Math.random();
  const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed, Utilities.Charset.UTF_8);
  return bytesToHex_(digest).slice(0, (bytesLength || 16) * 2);
}

/**
 * Hashes a password with a per-user salt and iterated HMAC-SHA256 stretching.
 * Stored format: "<iterations>$<saltHex>$<hashHex>"
 */
function hashPassword_(password, existingSaltHex) {
  assert_(typeof password === 'string' && password.length >= 6, 'Mật khẩu phải có ít nhất 6 ký tự.', 400);
  const saltHex = existingSaltHex || randomHex_(16);
  let acc = bytesToHex_(
    Utilities.computeHmacSha256Signature(password + ':' + saltHex, saltHex, Utilities.Charset.UTF_8)
  );
  for (let i = 1; i < PBKDF_ITERATIONS; i++) {
    acc = bytesToHex_(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, acc + ':' + password + ':' + saltHex, Utilities.Charset.UTF_8)
    );
  }
  return `${PBKDF_ITERATIONS}$${saltHex}$${acc}`;
}

/**
 * Verifies a plaintext password against a stored iterated hash.
 */
function verifyPassword_(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') {
    return false;
  }
  const parts = storedHash.split('$');
  if (parts.length !== 3) {
    return false;
  }
  const iterations = Number(parts[0]);
  const saltHex = parts[1];
  const expectedHex = parts[2];
  if (!Number.isInteger(iterations) || iterations < 1 || !saltHex || !expectedHex) {
    return false;
  }
  let acc = bytesToHex_(
    Utilities.computeHmacSha256Signature(password + ':' + saltHex, saltHex, Utilities.Charset.UTF_8)
  );
  for (let i = 1; i < iterations; i++) {
    acc = bytesToHex_(
      Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, acc + ':' + password + ':' + saltHex, Utilities.Charset.UTF_8)
    );
  }
  return safeCompare_(acc, expectedHex);
}

/**
 * Base64URL encoding helper (without padding).
 */
function base64UrlEncode_(input) {
  const encoded = typeof input === 'string'
    ? Utilities.base64EncodeWebSafe(input, Utilities.Charset.UTF_8)
    : Utilities.base64EncodeWebSafe(input);
  return encoded.replace(/=+$/, '');
}

/**
 * Base64URL decoding helper to UTF-8 string.
 */
function base64UrlDecodeString_(input) {
  let padded = String(input || '').replace(/-/g, '+').replace(/_/g, '/');
  while (padded.length % 4 !== 0) {
    padded += '=';
  }
  const bytes = Utilities.base64Decode(padded);
  return Utilities.newBlob(bytes).getDataAsString('UTF-8');
}

/**
 * Retrieves or lazily initializes the server HMAC signing secret.
 */
function getAuthSecret_() {
  const props = PropertiesService.getScriptProperties();
  let secret = props.getProperty('AUTH_SECRET');
  if (!secret) {
    secret = randomHex_(32) + randomHex_(32);
    props.setProperty('AUTH_SECRET', secret);
  }
  return secret;
}

/**
 * Signs a session token using HMAC-SHA256.
 */
function signToken_(payloadObj) {
  const header = { alg: 'HS256', typ: 'FTM' };
  const nowSec = Math.floor(Date.now() / 1000);
  const fullPayload = Object.assign({}, payloadObj, {
    jti: generateId_('TOK'),
    iat: nowSec,
    exp: nowSec + TOKEN_TTL_SECONDS,
  });
  const headerB64 = base64UrlEncode_(JSON.stringify(header));
  const payloadB64 = base64UrlEncode_(JSON.stringify(fullPayload));
  const signingInput = `${headerB64}.${payloadB64}`;
  const sigBytes = Utilities.computeHmacSha256Signature(signingInput, getAuthSecret_(), Utilities.Charset.UTF_8);
  const sigB64 = base64UrlEncode_(sigBytes);
  return `${signingInput}.${sigB64}`;
}

/**
 * Verifies token signature and expiration. Returns payload or null.
 */
function verifyToken_(token) {
  if (!token || typeof token !== 'string') {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }
  const signingInput = `${parts[0]}.${parts[1]}`;
  const expectedSigBytes = Utilities.computeHmacSha256Signature(signingInput, getAuthSecret_(), Utilities.Charset.UTF_8);
  const expectedSigB64 = base64UrlEncode_(expectedSigBytes);
  if (!safeCompare_(parts[2], expectedSigB64)) {
    return null;
  }
  try {
    const payload = JSON.parse(base64UrlDecodeString_(parts[1]));
    const nowSec = Math.floor(Date.now() / 1000);
    if (!payload || !payload.sub || !payload.exp || payload.exp < nowSec) {
      return null;
    }
    return payload;
  } catch (err) {
    return null;
  }
}

/**
 * Sanitizes trimmed string input.
 */
function sanitizeString_(value, maxLength) {
  if (value === null || value === undefined) return '';
  const str = String(value).trim();
  return maxLength ? str.slice(0, maxLength) : str;
}

/**
 * Validates YYYY-MM-DD date format.
 */
function isValidDateStr_(str) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) return false;
  const parts = str.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return (
    d.getUTCFullYear() === parts[0] &&
    d.getUTCMonth() === parts[1] - 1 &&
    d.getUTCDate() === parts[2]
  );
}

/**
 * Safely parses JSON string with fallback.
 */
function safeJsonParse_(str, fallback) {
  if (!str || typeof str !== 'string') return fallback;
  try {
    return JSON.parse(str);
  } catch (e) {
    return fallback;
  }
}

/**
 * Creates standard JSON response for Google Apps Script Web App.
 */
function jsonResponse_(success, data, errorMsg, code) {
  const body = {
    success: Boolean(success),
    code: code || (success ? 200 : 400),
    data: success ? (data === undefined ? null : data) : null,
    error: success ? null : String(errorMsg || 'Đã xảy ra lỗi.'),
    timestamp: nowIso_(),
  };
  return ContentService.createTextOutput(JSON.stringify(body)).setMimeType(ContentService.MimeType.JSON);
}

