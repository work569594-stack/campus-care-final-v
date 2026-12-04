import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  assignIssueTechnician,
  computeCampusStats,
  createComplaintRecord,
  createIssueRecord,
  createUserAccount,
  createUserSession,
  deleteSessionByToken,
  ensureAdminForPasscodeLogin,
  getIssueById,
  getMyIssueDetails,
  getSessionIdentityByToken,
  hasAnyAdmin,
  listAllComplaints,
  listIssues,
  listMyComplaints,
  listMyIssues,
  listPublicMapIssues,
  listRooms,
  listTechnicians,
  listWorkerIssues,
  listWorkerRosterForClaim,
  lookupTicket,
  registerWorkerAccount,
  timingSafeEqualStrings,
  updateComplaintAdmin,
  updateIssueStatus,
  UPLOAD_DIR,
  verifyCompletedIssue,
  verifyUserCredentials,
  workerUpdateIssueStatus,
  type SessionIdentity,
} from './server/db.ts';
import {
  adminClaimSchema,
  adminComplaintUpdateSchema,
  adminVerifyIssueSchema,
  assignTechnicianSchema,
  createComplaintSchema,
  createIssueSchema,
  MAX_PHOTO_BYTES,
  studentSignInSchema,
  studentSignUpSchema,
  ticketLookupSchema,
  updateStatusSchema,
  workerRegisterSchema,
  workerUpdateStatusSchema,
} from './src/lib/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getCliArg(name: string): string | undefined {
  const flag = `--${name}`;
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1];
  }
  const eq = process.argv.find((arg) => arg.startsWith(`${flag}=`));
  return eq ? eq.slice(flag.length + 1) : undefined;
}

const isProduction = process.env.NODE_ENV === 'production';
const cliPort = Number(getCliArg('port'));
const cliHost = getCliArg('host');
const envPort = Number(process.env.PORT || 0);
const nginxPort = Number(process.env.NGINX_PORT || 0);
const defaultAppPort = Number(process.env.DEFAULT_APP_PORT || 3000);
const PORT =
  Number.isFinite(cliPort) && cliPort > 0
    ? cliPort
    : !isProduction && envPort > 0 && envPort === nginxPort
      ? defaultAppPort
      : envPort > 0
        ? envPort
        : defaultAppPort;
const HOST = cliHost || process.env.HOST || '0.0.0.0';
const SESSION_COOKIE_NAME = 'cc_session';
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;
type AuthScope = 'student' | 'worker' | 'admin';

const ROLE_COOKIE_MAP: Record<AuthScope, string> = {
  student: 'cc_student_session',
  worker: 'cc_worker_session',
  admin: 'cc_admin_session',
};

interface AuthenticatedRequest extends Request {
  auth?: SessionIdentity | null;
  sessionToken?: string | null;
  authScope?: AuthScope | null;
}

function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const rawVal = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(rawVal);
    } catch {
      result[key] = rawVal;
    }
  }
  return result;
}

function isRequestHttps(req: Request): boolean {
  if (req.secure) return true;
  const proto = req.get('x-forwarded-proto');
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') return true;
  const origin = req.get('origin');
  if (typeof origin === 'string' && origin.startsWith('https://')) return true;
  const referer = req.get('referer');
  if (typeof referer === 'string' && referer.startsWith('https://')) return true;
  const appUrl = process.env.APP_URL;
  if (typeof appUrl === 'string' && appUrl.startsWith('https://')) return true;
  return false;
}

function buildCookieString(name: string, value: string, maxAgeSeconds: number, isHttps: boolean): string {
  const parts = [
    `${name}=${value ? encodeURIComponent(value) : ''}`,
    'Path=/',
    'HttpOnly',
    `Max-Age=${maxAgeSeconds}`,
    isHttps ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Lax',
  ];
  return parts.join('; ');
}

function setSessionCookie(req: Request, res: Response, token: string, scope: AuthScope): void {
  const isHttps = isRequestHttps(req);
  const roleCookie = ROLE_COOKIE_MAP[scope];
  res.setHeader('Set-Cookie', [
    buildCookieString(roleCookie, token, SESSION_MAX_AGE_SECONDS, isHttps),
    buildCookieString(SESSION_COOKIE_NAME, token, SESSION_MAX_AGE_SECONDS, isHttps),
  ]);
}

function clearSessionCookies(
  req: Request,
  res: Response,
  scope: AuthScope | 'all' | null,
  revokedToken?: string | null,
): void {
  const isHttps = isRequestHttps(req);
  const cookies = parseCookies(req.headers.cookie);
  const toClear = new Set<string>();

  if (scope === 'all') {
    toClear.add(SESSION_COOKIE_NAME);
    toClear.add(ROLE_COOKIE_MAP.student);
    toClear.add(ROLE_COOKIE_MAP.worker);
    toClear.add(ROLE_COOKIE_MAP.admin);
  } else {
    if (scope && ROLE_COOKIE_MAP[scope]) {
      toClear.add(ROLE_COOKIE_MAP[scope]);
    }
    if (!revokedToken || cookies[SESSION_COOKIE_NAME] === revokedToken) {
      toClear.add(SESSION_COOKIE_NAME);
    }
    for (const cookieName of Object.values(ROLE_COOKIE_MAP)) {
      if (revokedToken && cookies[cookieName] === revokedToken) {
        toClear.add(cookieName);
      }
    }
    if (toClear.size === 0) {
      toClear.add(SESSION_COOKIE_NAME);
    }
  }

  res.setHeader(
    'Set-Cookie',
    Array.from(toClear).map((name) => buildCookieString(name, '', 0, isHttps)),
  );
}

function parseScopeValue(raw: unknown): AuthScope | null {
  if (raw === 'student' || raw === 'worker' || raw === 'admin') {
    return raw;
  }
  return null;
}

function resolveScopeFromRequest(req: Request): AuthScope | null {
  if (req.path.startsWith('/admin') || req.path.startsWith('/technicians')) {
    return 'admin';
  }
  if (req.path.startsWith('/worker')) {
    return 'worker';
  }
  if (
    req.path.startsWith('/issues/mine') ||
    req.path.startsWith('/complaints/mine') ||
    req.path === '/issues' ||
    req.path === '/complaints'
  ) {
    return 'student';
  }
  return parseScopeValue(req.query.scope) ?? parseScopeValue(req.get('x-auth-scope'));
}

function extractBearerToken(req: Request): string | null {
  const authHeader = req.get('authorization');
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function attachSession(req: AuthenticatedRequest, _res: Response, next: NextFunction): void {
  const bearerToken = extractBearerToken(req);
  const cookies = parseCookies(req.headers.cookie);
  const scope = resolveScopeFromRequest(req);
  const scopedCookieToken = scope ? cookies[ROLE_COOKIE_MAP[scope]] || null : null;
  const cookieToken = scopedCookieToken || cookies[SESSION_COOKIE_NAME] || null;
  const token = bearerToken || cookieToken;
  req.authScope = scope;
  req.sessionToken = token;
  req.auth = token ? getSessionIdentityByToken(token) : null;
  next();
}

function getAllowedHosts(req: Request): Set<string> {
  const hosts = new Set<string>();
  const host = req.get('host');
  if (host) hosts.add(host.split(',')[0].trim());
  const fwdHost = req.get('x-forwarded-host');
  if (fwdHost) hosts.add(fwdHost.split(',')[0].trim());
  const appUrl = process.env.APP_URL;
  if (appUrl && appUrl !== 'MY_APP_URL') {
    try {
      hosts.add(new URL(appUrl).host);
    } catch {
      // ignore invalid APP_URL
    }
  }
  return hosts;
}

function verifyMutationOrigin(req: Request, res: Response, next: NextFunction): void {
  const hasCustomHeader = req.get('x-requested-with') === 'CampusCare';
  if (!hasCustomHeader) {
    res.status(403).json({ error: 'Missing required request header.' });
    return;
  }

  const origin = req.get('origin');
  if (origin) {
    const allowedHosts = getAllowedHosts(req);
    try {
      const parsedOrigin = new URL(origin);
      if (allowedHosts.size > 0 && !allowedHosts.has(parsedOrigin.host)) {
        res.status(403).json({ error: 'Cross-origin request blocked.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Invalid request origin.' });
      return;
    }
  }

  next();
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
    return;
  }
  next();
}

function requireWorker(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'Worker sign-in required.' });
    return;
  }
  if (!req.auth.isWorker || !req.auth.technician) {
    res.status(403).json({ error: 'Access restricted to registered maintenance workers.' });
    return;
  }
  next();
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth) {
    res.status(401).json({ error: 'Staff sign-in required.' });
    return;
  }
  if (!req.auth.isAdmin) {
    res.status(403).json({ error: 'Access restricted to college staff.' });
    return;
  }
  next();
}

function detectImageExtension(buf: Buffer): { ext: 'jpg' | 'png' | 'webp'; mime: string } | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { ext: 'jpg', mime: 'image/jpeg' };
  }
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { ext: 'webp', mime: 'image/webp' };
  }
  return null;
}

const sseClients = new Set<Response>();

function broadcastIssuesChanged(): void {
  for (const client of sseClients) {
    try {
      client.write('event: issues_changed\ndata: {}\n\n');
    } catch {
      sseClients.delete(client);
    }
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.set('etag', false);

  // Raw image upload parser before JSON parser for /api/uploads
  app.use(
    '/api/uploads',
    express.raw({
      type: ['image/jpeg', 'image/png', 'image/webp'],
      limit: `${MAX_PHOTO_BYTES + 1024}b`,
    }),
  );
  app.use(express.json({ limit: '1mb' }));

  // Prevent browser/proxy stale caching on dynamic API endpoints (keep uploaded images cacheable)
  app.use('/api', (req, res, next) => {
    if (!(req.method === 'GET' && req.path.startsWith('/uploads/'))) {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, private');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
    }
    next();
  });

  app.use('/api', attachSession);

  // Apply origin + custom header check to mutating API routes
  app.use('/api', (req, res, next) => {
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || req.method === 'DELETE') {
      verifyMutationOrigin(req, res, next);
      return;
    }
    next();
  });

  // -------------------------------------------------------------------------
  // Auth & Session Routes (Student, Worker & Admin)
  // -------------------------------------------------------------------------

  app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
    if (!req.auth) {
      res.json({
        user: null,
        profile: null,
        isAdmin: false,
        isWorker: false,
        technician: null,
        sessionToken: null,
      });
      return;
    }
    res.json({
      ...req.auth,
      sessionToken: req.sessionToken ?? null,
    });
  });

  app.post('/api/auth/register', (req: AuthenticatedRequest, res) => {
    const parsed = studentSignUpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid signup details.' });
      return;
    }

    try {
      const identity = createUserAccount({
        email: parsed.data.email,
        password: parsed.data.password,
        full_name: parsed.data.full_name,
        enrollment_no: parsed.data.enrollment_no,
        role: 'student',
      });
      const session = createUserSession(identity.user.id);
      setSessionCookie(req, res, session.token, 'student');
      res.status(201).json({ ...identity, sessionToken: session.token });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to register account.';
      const status = message.toLowerCase().includes('already exists') ? 409 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/auth/login', (req: AuthenticatedRequest, res) => {
    const parsed = studentSignInSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
      return;
    }

    const identity = verifyUserCredentials(parsed.data.email, parsed.data.password);
    if (!identity) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const session = createUserSession(identity.user.id);
    setSessionCookie(req, res, session.token, 'student');
    res.json({ ...identity, sessionToken: session.token });
  });

  app.get('/api/auth/worker/roster', (_req, res) => {
    res.json(listWorkerRosterForClaim());
  });

  app.post('/api/auth/worker/register', (req: AuthenticatedRequest, res) => {
    const parsed = workerRegisterSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid worker registration details.',
      });
      return;
    }

    try {
      const identity = registerWorkerAccount({
        roster_technician_id: parsed.data.roster_technician_id || null,
        full_name: parsed.data.full_name,
        specialty: parsed.data.specialty,
        phone: parsed.data.phone,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      const session = createUserSession(identity.user.id);
      setSessionCookie(req, res, session.token, 'worker');
      res.status(201).json({ ...identity, sessionToken: session.token });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to register worker account.';
      const status = message.toLowerCase().includes('already') ? 409 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/auth/worker/login', (req: AuthenticatedRequest, res) => {
    const parsed = studentSignInSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
      return;
    }

    const identity = verifyUserCredentials(parsed.data.email, parsed.data.password);
    if (!identity) {
      res.status(401).json({ error: 'Invalid worker email or password.' });
      return;
    }

    if (!identity.isWorker || !identity.technician) {
      res.status(403).json({ error: 'Access restricted to registered maintenance workers.' });
      return;
    }

    const session = createUserSession(identity.user.id);
    setSessionCookie(req, res, session.token, 'worker');
    res.json({ ...identity, sessionToken: session.token });
  });

  app.get('/api/auth/admin/status', (_req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
    const adminExists = hasAnyAdmin();
    res.json({
      needsAdminSetup: !adminExists && envPasscode.length === 0,
      hasEnvPasscode: envPasscode.length > 0,
    });
  });

  app.post('/api/auth/admin/claim', (req: AuthenticatedRequest, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
    if (envPasscode.length > 0 || hasAnyAdmin()) {
      res.status(403).json({
        error: 'Staff admin account is already configured. Please use Staff Sign In.',
      });
      return;
    }

    const parsed = adminClaimSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid admin setup input.' });
      return;
    }

    try {
      const identity = createUserAccount({
        email: parsed.data.email,
        password: parsed.data.password,
        full_name: parsed.data.full_name,
        enrollment_no: null,
        role: 'admin',
      });
      const session = createUserSession(identity.user.id);
      setSessionCookie(req, res, session.token, 'admin');
      res.status(201).json({ ...identity, sessionToken: session.token });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to claim admin account.';
      res.status(400).json({ error: message });
    }
  });

  app.post('/api/auth/admin/login', (req: AuthenticatedRequest, res) => {
    const parsed = studentSignInSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid credentials.' });
      return;
    }

    const envPasscode = process.env.ADMIN_PASSCODE?.trim() ?? '';
    if (envPasscode.length > 0 && timingSafeEqualStrings(parsed.data.password, envPasscode)) {
      const identity = ensureAdminForPasscodeLogin(parsed.data.email);
      const session = createUserSession(identity.user.id);
      setSessionCookie(req, res, session.token, 'admin');
      res.json({ ...identity, sessionToken: session.token });
      return;
    }

    const identity = verifyUserCredentials(parsed.data.email, parsed.data.password);
    if (!identity) {
      res.status(401).json({ error: 'Invalid staff email or password.' });
      return;
    }

    if (!identity.isAdmin) {
      res.status(403).json({ error: 'Access restricted to college staff' });
      return;
    }

    const session = createUserSession(identity.user.id);
    setSessionCookie(req, res, session.token, 'admin');
    res.json({ ...identity, sessionToken: session.token });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    res.json({
      message:
        'Password recovery for MITS CampusCare accounts is verified through MITS Estates IT Support (estates@mitsgwalior.in).',
    });
  });

  app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
    const bodyScope = req.body?.scope === 'all' ? 'all' : parseScopeValue(req.body?.scope);
    const scope = bodyScope ?? req.authScope ?? null;
    const cookies = parseCookies(req.headers.cookie);
    const scopedToken =
      scope && scope !== 'all' ? cookies[ROLE_COOKIE_MAP[scope]] || null : null;
    const tokenToDelete = extractBearerToken(req) || scopedToken || req.sessionToken || null;

    if (tokenToDelete) {
      deleteSessionByToken(tokenToDelete);
    }
    clearSessionCookies(req, res, scope, tokenToDelete);
    res.json({ ok: true });
  });

  // -------------------------------------------------------------------------
  // Uploads (Confined Disk Storage)
  // -------------------------------------------------------------------------

  app.post('/api/uploads', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Upload a valid JPEG, PNG, or WebP image.' });
      return;
    }
    if (req.body.length > MAX_PHOTO_BYTES) {
      res.status(400).json({ error: 'Image exceeds the 5 MB size limit.' });
      return;
    }

    const detected = detectImageExtension(req.body);
    if (!detected) {
      res.status(400).json({ error: 'Only JPEG, PNG, or WebP images are allowed.' });
      return;
    }

    const filename = `${crypto.randomUUID()}.${detected.ext}`;
    const destPath = path.resolve(UPLOAD_DIR, filename);
    if (!destPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }

    fs.writeFileSync(destPath, req.body);
    res.status(201).json({ url: `/api/uploads/${filename}` });
  });

  app.get('/api/uploads/:filename', (req, res) => {
    const filename = req.params.filename;
    if (!/^[a-f0-9-]+\.(jpg|png|webp)$/i.test(filename)) {
      res.status(400).json({ error: 'Invalid image filename.' });
      return;
    }

    const targetPath = path.resolve(UPLOAD_DIR, filename);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  // -------------------------------------------------------------------------
  // Campus Directory, Stats, Reports & Ticket Tracking Routes
  // -------------------------------------------------------------------------

  app.get('/api/rooms', (_req, res) => {
    res.json(listRooms());
  });

  app.get('/api/stats', (_req, res) => {
    res.json(computeCampusStats());
  });

  app.get('/api/map/issues', (_req, res) => {
    res.json(listPublicMapIssues());
  });

  app.get('/api/issues/ticket/:ticketId', (req, res) => {
    const parsed = ticketLookupSchema.safeParse(req.params.ticketId);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid ticket ID.' });
      return;
    }

    const result = lookupTicket(parsed.data);
    if (!result) {
      res.status(404).json({ error: `No ticket found matching ${parsed.data}.` });
      return;
    }

    res.json(result);
  });

  app.get('/api/issues/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    const items = listMyIssues(req.auth!.user.id);
    res.json(items);
  });

  app.get('/api/issues/mine/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const result = getMyIssueDetails(req.params.id, req.auth!.user.id);
    if (!result) {
      const existing = getIssueById(req.params.id, false);
      if (existing) {
        res.status(403).json({ error: 'Access denied: you can only view your own complaint record.' });
        return;
      }
      res.status(404).json({ error: 'Complaint record not found.' });
      return;
    }
    res.json(result);
  });

  app.post('/api/issues', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = createIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid issue report details.',
      });
      return;
    }

    try {
      const created = createIssueRecord(req.auth!.user.id, parsed.data);
      broadcastIssuesChanged();
      res.status(201).json(created);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to create report.';
      const status =
        message.toLowerCase().includes('rate limit') || message.toLowerCase().includes('limit reached')
          ? 429
          : 400;
      res.status(status).json({ error: message });
    }
  });

  // -------------------------------------------------------------------------
  // Student Complaint Box & Escalation Routes
  // -------------------------------------------------------------------------

  app.get('/api/complaints/mine', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json(listMyComplaints(req.auth!.user.id));
  });

  app.post('/api/complaints', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = createComplaintSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid complaint details.',
      });
      return;
    }

    try {
      const created = createComplaintRecord(req.auth!.user.id, {
        complaint_type: parsed.data.complaint_type,
        ticket_id: parsed.data.ticket_id || null,
        room_id: parsed.data.room_id || null,
        subject: parsed.data.subject,
        message: parsed.data.message,
      });
      broadcastIssuesChanged();
      res.status(201).json(created);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to submit complaint.';
      res.status(400).json({ error: message });
    }
  });

  // -------------------------------------------------------------------------
  // Worker Portal Routes (Strict Worker Role + Assignment Ownership)
  // -------------------------------------------------------------------------

  app.get('/api/worker/issues', requireWorker, (req: AuthenticatedRequest, res) => {
    const items = listWorkerIssues(req.auth!.technician!.id);
    res.json(items);
  });

  app.patch('/api/worker/issues/:id/status', requireWorker, (req: AuthenticatedRequest, res) => {
    const parsed = workerUpdateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid worker status update.',
      });
      return;
    }

    try {
      const updated = workerUpdateIssueStatus(
        req.params.id,
        req.auth!.technician!.id,
        req.auth!.user.id,
        parsed.data.status,
        parsed.data.note,
        parsed.data.completion_photo_urls,
      );
      broadcastIssuesChanged();
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update complaint status.';
      const status =
        message === 'Ticket not found.'
          ? 404
          : message.startsWith('Access denied')
            ? 403
            : 400;
      res.status(status).json({ error: message });
    }
  });

  // -------------------------------------------------------------------------
  // Admin Maintenance, Verification & Escalation Routes
  // -------------------------------------------------------------------------

  app.get('/api/technicians', requireAdmin, (_req, res) => {
    res.json(listTechnicians());
  });

  app.get('/api/admin/issues', requireAdmin, (req, res) => {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const urgency = typeof req.query.urgency === 'string' ? req.query.urgency : undefined;
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const building = typeof req.query.building === 'string' ? req.query.building : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const overdueOnly = req.query.overdueOnly === 'true';
    const includeDemo = req.query.includeDemo !== 'false';

    res.json(listIssues({ status, urgency, category, building, search, overdueOnly, includeDemo }));
  });

  app.patch('/api/admin/issues/:id/status', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = updateStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status update.' });
      return;
    }

    try {
      const updated = updateIssueStatus(
        req.params.id,
        parsed.data.status,
        req.auth!.user.id,
        parsed.data.note,
      );
      broadcastIssuesChanged();
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update issue status.';
      const status = message === 'Ticket not found.' ? 404 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.patch('/api/admin/issues/:id/verify', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = adminVerifyIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid verification request.' });
      return;
    }

    try {
      const updated = verifyCompletedIssue(
        req.params.id,
        req.auth!.user.id,
        parsed.data.approved,
        parsed.data.note,
      );
      broadcastIssuesChanged();
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to verify completion.';
      const status = message === 'Ticket not found.' ? 404 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.patch('/api/admin/issues/:id/assign', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = assignTechnicianSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid worker assignment.' });
      return;
    }

    try {
      const updated = assignIssueTechnician(
        req.params.id,
        parsed.data.technicianId,
        req.auth!.user.id,
      );
      broadcastIssuesChanged();
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to assign worker.';
      const status = message === 'Ticket not found.' ? 404 : 400;
      res.status(status).json({ error: message });
    }
  });

  app.get('/api/admin/complaints', requireAdmin, (_req, res) => {
    res.json(listAllComplaints());
  });

  app.patch('/api/admin/complaints/:id', requireAdmin, (req: AuthenticatedRequest, res) => {
    const parsed = adminComplaintUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid complaint update.',
      });
      return;
    }

    try {
      const updated = updateComplaintAdmin(req.params.id, req.auth!.user.id, parsed.data);
      broadcastIssuesChanged();
      res.json(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to update complaint.';
      const status = message === 'Complaint record not found.' ? 404 : 400;
      res.status(status).json({ error: message });
    }
  });

  // -------------------------------------------------------------------------
  // Realtime Server-Sent Events Stream
  // -------------------------------------------------------------------------

  app.get('/api/events/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();
    res.write(': connected\n\n');

    sseClients.add(res);
    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // -------------------------------------------------------------------------
  // Vite Middleware (Dev) & Static Assets (Production)
  // -------------------------------------------------------------------------

  if (!isProduction) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vitePromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: {
          middlewareMode: true,
          hmr: !disableHmr,
          ...(disableHmr ? { ws: false as const } : {}),
        },
        appType: 'spa',
      }),
    );
    vitePromise.catch((err) => {
      console.error('Failed to initialize Vite dev middleware:', err);
    });
    app.use(async (req, res, next) => {
      try {
        const vite = await vitePromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  const server = app.listen(PORT, HOST, () => {
    console.log(`CampusCare server running on http://${HOST}:${PORT}`);
  });
  server.on('error', (err) => {
    console.error(`CampusCare server failed to listen on ${HOST}:${PORT}:`, err);
    process.exit(1);
  });
}

void startServer();
