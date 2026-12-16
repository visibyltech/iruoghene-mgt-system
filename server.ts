import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = fs.existsSync(firebaseConfigPath)
  ? JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8'))
  : { projectId: '' };

const PORT = 3000;
const app = express();
app.set('trust proxy', 1);

// In-memory replay & duplicate protection stores
const verifiedPaystackRefs = new Set<string>();
const recentSmsDedupMap = new Map<string, number>();

// Cached Google x509 public certs for Firebase ID token verification
let cachedCerts: Record<string, string> = {};
let certsExpiryMs = 0;

async function getGooglePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiryMs && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Unable to fetch Google public certificates for token verification.');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeSec = maxAgeMatch ? parseInt(maxAgeMatch[1], 10) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiryMs = now + maxAgeSec * 1000;
  return cachedCerts;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  const parts = idToken.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed Firebase ID token.');
  }
  const [headerB64, payloadB64, signatureB64] = parts;
  const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));

  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Invalid token algorithm or key identifier.');
  }

  const certs = await getGooglePublicCerts();
  const cert = certs[header.kid];
  if (!cert) {
    throw new Error('Token signing certificate not recognized.');
  }

  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = Buffer.from(signatureB64, 'base64url');
  if (!verifier.verify(cert, signature)) {
    throw new Error('Invalid Firebase ID token signature.');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const projectId = firebaseConfig.projectId;
  if (!projectId || payload.aud !== projectId) {
    throw new Error('Token audience mismatch.');
  }
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) {
    throw new Error('Token issuer mismatch.');
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    throw new Error('Firebase ID token expired.');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('Missing subject in token.');
  }
  if (payload.email_verified !== true) {
    throw new Error('Verified email required.');
  }

  return {
    uid: payload.sub,
    email: String(payload.email || '').toLowerCase(),
    emailVerified: true,
  };
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function requireStaffAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Missing Bearer token.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    const user = await verifyFirebaseIdToken(token);
    (req as express.Request & { authUser?: VerifiedFirebaseUser }).authUser = user;
    next();
  } catch (err) {
    res.status(401).json({ error: err instanceof Error ? err.message : 'Unauthorized' });
  }
}

function requireWebsiteBridgeKey(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const configuredKey = process.env.PUBLIC_WEBSITE_API_KEY || '';
  if (!configuredKey) {
    res.status(503).json({
      configured: false,
      error: 'PUBLIC_WEBSITE_API_KEY is not configured on the SMIS server.',
    });
    return;
  }
  const providedKey = String(req.headers['x-website-api-key'] || '');
  if (!providedKey || !timingSafeMatch(providedKey, configuredKey)) {
    res.status(403).json({ error: 'Invalid or missing X-Website-API-Key.' });
    return;
  }
  next();
}

// 1. Paystack Signed Webhook (MUST come before express.json to inspect raw body)
app.post(
  '/api/paystack/webhook',
  express.raw({ type: 'application/json' }),
  (req, res) => {
    const secret = process.env.PAYSTACK_SECRET_KEY || '';
    if (!secret) {
      res.status(503).json({ error: 'PAYSTACK_SECRET_KEY is not configured.' });
      return;
    }
    const signature = String(req.headers['x-paystack-signature'] || '');
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const expectedHash = crypto
      .createHmac('sha512', secret)
      .update(rawBody)
      .digest('hex');

    if (!signature || !timingSafeMatch(signature, expectedHash)) {
      res.status(401).json({ error: 'Invalid Paystack webhook signature.' });
      return;
    }

    try {
      const event = JSON.parse(rawBody.toString('utf8'));
      const reference = String(event?.data?.reference || '');
      if (event.event === 'charge.success' && reference) {
        verifiedPaystackRefs.add(reference);
      }
      res.status(200).json({ received: true, event: event.event || 'unknown' });
    } catch {
      res.status(400).json({ error: 'Invalid JSON webhook payload.' });
    }
  }
);

app.use(express.json({ limit: '1mb' }));

// 2. Integration Health / Config Status (Never exposes secrets)
app.get('/api/integrations/status', requireStaffAuth, (_req, res) => {
  res.json({
    paystack: {
      configured: Boolean(process.env.PAYSTACK_SECRET_KEY),
      publicKeyConfigured: Boolean(process.env.PAYSTACK_PUBLIC_KEY),
      publicKey: process.env.PAYSTACK_PUBLIC_KEY || null,
    },
    sms: {
      configured: Boolean(process.env.SMS_API_KEY),
      provider: process.env.SMS_PROVIDER || 'termii',
      senderId: process.env.SMS_SENDER_ID || 'IDS_SCHOOL',
    },
    publicWebsite: {
      apiKeyConfigured: Boolean(process.env.PUBLIC_WEBSITE_API_KEY),
      websiteUrl: process.env.PUBLIC_WEBSITE_URL || 'https://iruogheneschool.edu.ng',
      firebaseProjectId: firebaseConfig.projectId || null,
    },
  });
});

// 3. Paystack Initialize Transaction (Server-side secret key)
app.post('/api/paystack/initialize', requireStaffAuth, async (req, res) => {
  const secret = process.env.PAYSTACK_SECRET_KEY || '';
  if (!secret) {
    res.status(503).json({
      configured: false,
      error:
        'PAYSTACK_SECRET_KEY is not configured in server environment secrets. Add it in Secrets to enable live Paystack payments.',
    });
    return;
  }

  const { email, amountNaira, studentId, studentName, term, session, reference } = req.body || {};
  if (
    typeof email !== 'string' ||
    !email.includes('@') ||
    typeof amountNaira !== 'number' ||
    amountNaira <= 0 ||
    typeof studentId !== 'string'
  ) {
    res.status(400).json({ error: 'Valid parent email, studentId, and positive amountNaira are required.' });
    return;
  }

  const ref =
    typeof reference === 'string' && reference.trim()
      ? reference.trim()
      : `IDS-PSK-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  if (verifiedPaystackRefs.has(ref)) {
    res.status(409).json({ error: 'Duplicate payment reference detected.' });
    return;
  }

  try {
    const paystackResp = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email,
        amount: Math.round(amountNaira * 100), // Paystack expects kobo
        currency: 'NGN',
        reference: ref,
        metadata: {
          school: 'Iruoghene Demonstration School',
          studentId,
          studentName: String(studentName || ''),
          term: String(term || ''),
          session: String(session || ''),
        },
      }),
    });

    const data = (await paystackResp.json()) as {
      status?: boolean;
      message?: string;
      data?: { authorization_url?: string; access_code?: string; reference?: string };
    };

    if (!paystackResp.ok || !data.status) {
      res.status(502).json({ error: data.message || 'Paystack initialization failed.' });
      return;
    }

    res.json({
      configured: true,
      reference: data.data?.reference || ref,
      authorizationUrl: data.data?.authorization_url,
      accessCode: data.data?.access_code,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Network error reaching Paystack.',
    });
  }
});

// 4. Paystack Server-Side Verification (No fake confirmations)
app.post('/api/paystack/verify', requireStaffAuth, async (req, res) => {
  const secret = process.env.PAYSTACK_SECRET_KEY || '';
  if (!secret) {
    res.status(503).json({
      configured: false,
      error:
        'PAYSTACK_SECRET_KEY is not configured in server environment secrets. Server-side verification requires live Paystack credentials.',
    });
    return;
  }

  const { reference, expectedAmountNaira } = req.body || {};
  if (typeof reference !== 'string' || !/^[a-zA-Z0-9_\-]+$/.test(reference)) {
    res.status(400).json({ error: 'Invalid Paystack transaction reference format.' });
    return;
  }

  if (verifiedPaystackRefs.has(reference)) {
    res.status(409).json({
      duplicate: true,
      error: 'This Paystack reference has already been verified and settled.',
    });
    return;
  }

  try {
    const verifyResp = await fetch(
      `https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`,
      {
        headers: {
          Authorization: `Bearer ${secret}`,
        },
      }
    );

    const payload = (await verifyResp.json()) as {
      status?: boolean;
      message?: string;
      data?: {
        status?: string;
        amount?: number;
        currency?: string;
        reference?: string;
        paid_at?: string;
        channel?: string;
      };
    };

    if (!verifyResp.ok || !payload.status || !payload.data) {
      res.status(502).json({ error: payload.message || 'Paystack verification failed.' });
      return;
    }

    const tx = payload.data;
    const paidNaira = (tx.amount || 0) / 100;
    if (tx.status !== 'success' || tx.currency !== 'NGN') {
      res.status(402).json({
        verified: false,
        status: tx.status || 'failed',
        error: `Transaction is ${tx.status || 'not successful'} on Paystack.`,
      });
      return;
    }

    if (typeof expectedAmountNaira === 'number' && paidNaira + 0.01 < expectedAmountNaira) {
      res.status(400).json({
        verified: false,
        error: `Amount mismatch: paid ₦${paidNaira.toLocaleString()} vs expected ₦${expectedAmountNaira.toLocaleString()}.`,
      });
      return;
    }

    verifiedPaystackRefs.add(reference);
    res.json({
      verified: true,
      reference: tx.reference,
      amountNaira: paidNaira,
      currency: tx.currency,
      paidAt: tx.paid_at,
      channel: tx.channel,
    });
  } catch (err) {
    res.status(502).json({
      error: err instanceof Error ? err.message : 'Unable to reach Paystack verification endpoint.',
    });
  }
});

// 5. Nigerian Bulk SMS Balance & Dispatch
app.get('/api/sms/balance', requireStaffAuth, async (_req, res) => {
  const apiKey = process.env.SMS_API_KEY || '';
  const provider = (process.env.SMS_PROVIDER || 'termii').toLowerCase();

  if (!apiKey) {
    res.json({
      configured: false,
      provider,
      balance: null,
      currency: 'NGN',
      message: 'SMS_API_KEY not configured in server environment variables.',
    });
    return;
  }

  try {
    if (provider === 'termii') {
      const resp = await fetch(
        `https://api.ng.termii.com/api/get-balance?api_key=${encodeURIComponent(apiKey)}`
      );
      const data = (await resp.json()) as { balance?: number; currency?: string; message?: string };
      if (!resp.ok) {
        res.status(502).json({ configured: true, provider, error: data.message || 'Termii balance check failed.' });
        return;
      }
      res.json({
        configured: true,
        provider: 'termii',
        balance: data.balance ?? null,
        currency: data.currency || 'NGN',
      });
      return;
    }

    if (provider === 'africastalking') {
      const username = process.env.SMS_USERNAME || 'sandbox';
      const resp = await fetch(
        `https://api.africastalking.com/version1/user?username=${encodeURIComponent(username)}`,
        {
          headers: { apiKey, Accept: 'application/json' },
        }
      );
      const data = (await resp.json()) as { UserData?: { balance?: string } };
      res.json({
        configured: true,
        provider: 'africastalking',
        balance: data.UserData?.balance || null,
        currency: 'NGN',
      });
      return;
    }

    res.json({
      configured: true,
      provider,
      balance: null,
      currency: 'NGN',
      message: 'Provider configured; balance check supported on Termii and Africa\'s Talking.',
    });
  } catch (err) {
    res.status(502).json({
      configured: true,
      provider,
      error: err instanceof Error ? err.message : 'Unable to query SMS gateway balance.',
    });
  }
});

app.post('/api/sms/send', requireStaffAuth, async (req, res) => {
  const apiKey = process.env.SMS_API_KEY || '';
  const provider = (process.env.SMS_PROVIDER || 'termii').toLowerCase();
  const senderId = process.env.SMS_SENDER_ID || 'IDS_SCHOOL';

  const { to, message, dedupKey } = req.body || {};
  if (typeof to !== 'string' || to.trim().length < 7 || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Valid recipient phone number and message text are required.' });
    return;
  }

  // Normalize Nigerian numbers (080... -> 23480...)
  const cleaned = to.replace(/[^\d+]/g, '');
  const normalizedPhone = cleaned.startsWith('0')
    ? `234${cleaned.slice(1)}`
    : cleaned.startsWith('+')
      ? cleaned.slice(1)
      : cleaned;

  const effectiveDedup = typeof dedupKey === 'string' && dedupKey ? dedupKey : `${normalizedPhone}:${message.slice(0, 40)}`;
  const now = Date.now();
  const prevSent = recentSmsDedupMap.get(effectiveDedup);
  if (prevSent && now - prevSent < 15 * 60 * 1000) {
    res.status(409).json({
      duplicateBlocked: true,
      error: 'Duplicate SMS prevented: identical notification was already processed within the last 15 minutes.',
    });
    return;
  }

  if (!apiKey) {
    res.status(503).json({
      configured: false,
      status: 'unconfigured',
      provider,
      normalizedPhone,
      error:
        'SMS_API_KEY is not configured in server environment secrets. Message logged as unconfigured without fake delivery.',
    });
    return;
  }

  try {
    let providerMessageId = '';
    if (provider === 'termii') {
      const resp = await fetch('https://api.ng.termii.com/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: normalizedPhone,
          from: senderId,
          sms: message.trim(),
          type: 'plain',
          channel: 'generic',
          api_key: apiKey,
        }),
      });
      const data = (await resp.json()) as { message_id?: string; message?: string };
      if (!resp.ok) {
        res.status(502).json({ status: 'failed', provider, error: data.message || 'Termii SMS failed.' });
        return;
      }
      providerMessageId = data.message_id || '';
    } else if (provider === 'africastalking') {
      const username = process.env.SMS_USERNAME || 'sandbox';
      const params = new URLSearchParams({
        username,
        to: `+${normalizedPhone}`,
        message: message.trim(),
        from: senderId,
      });
      const resp = await fetch('https://api.africastalking.com/version1/messaging', {
        method: 'POST',
        headers: {
          apiKey,
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });
      if (!resp.ok) {
        res.status(502).json({ status: 'failed', provider, error: 'Africa\'s Talking SMS failed.' });
        return;
      }
      providerMessageId = `AT-${Date.now()}`;
    } else {
      const params = new URLSearchParams({
        token: apiKey,
        sender: senderId,
        to: normalizedPhone,
        message: message.trim(),
        type: '0',
        routing: '3',
      });
      const resp = await fetch('https://app.smartsmssolutions.com/io/api/client/v1/sms/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: params.toString(),
      });
      if (!resp.ok) {
        res.status(502).json({ status: 'failed', provider, error: 'SmartSMS dispatch failed.' });
        return;
      }
      providerMessageId = `SMARTSMS-${Date.now()}`;
    }

    recentSmsDedupMap.set(effectiveDedup, now);
    const pages = Math.max(1, Math.ceil(message.trim().length / 160));
    res.json({
      configured: true,
      status: 'sent',
      provider,
      providerMessageId,
      normalizedPhone,
      costNaira: pages * 4.5,
    });
  } catch (err) {
    res.status(502).json({
      configured: true,
      status: 'failed',
      provider,
      error: err instanceof Error ? err.message : 'SMS gateway request failed.',
    });
  }
});

// 6. Public Website Bridge API (Connected to separate Iruoghene public website)
app.get('/api/public-website/health', requireWebsiteBridgeKey, (_req, res) => {
  res.json({
    ok: true,
    institution: 'Iruoghene Demonstration School, Nigeria',
    motto: 'IN GOD WE GROW',
    sharedFirebaseProjectId: firebaseConfig.projectId,
    sharedFirestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
    timestamp: new Date().toISOString(),
  });
});

app.post('/api/public-website/paystack/initialize', requireWebsiteBridgeKey, async (req, res) => {
  const secret = process.env.PAYSTACK_SECRET_KEY || '';
  if (!secret) {
    res.status(503).json({ error: 'PAYSTACK_SECRET_KEY not configured on SMIS server.' });
    return;
  }
  const { parentEmail, amountNaira, studentIdNumber, callbackUrl } = req.body || {};
  if (typeof parentEmail !== 'string' || typeof amountNaira !== 'number' || amountNaira <= 0) {
    res.status(400).json({ error: 'Valid parentEmail and positive amountNaira required.' });
    return;
  }
  const ref = `IDS-WEB-${Date.now()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  const resp = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secret}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: parentEmail,
      amount: Math.round(amountNaira * 100),
      currency: 'NGN',
      reference: ref,
      callback_url: typeof callbackUrl === 'string' ? callbackUrl : undefined,
      metadata: { source: 'public_website_parent_portal', studentIdNumber },
    }),
  });
  const data = (await resp.json()) as { status?: boolean; data?: unknown; message?: string };
  if (!resp.ok || !data.status) {
    res.status(502).json({ error: data.message || 'Paystack initialization failed.' });
    return;
  }
  res.json({ reference: ref, data: data.data });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Iruoghene Demonstration School SMIS running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
