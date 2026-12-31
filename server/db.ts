import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { CAMPUS_ROOMS } from '../src/lib/campus.ts';
import type {
  AccountStatus,
  AdminUserRecord,
  Announcement,
  AnnouncementAudience,
  AnnouncementCategory,
  AppRole,
  AuditLogEntry,
  AuthIdentitySummary,
  BuildingCategory,
  CampusBuilding,
  CampusFloor,
  CampusStats,
  ComplaintStatus,
  ComplaintType,
  CreateComplaintInput,
  CreateIssueInput,
  Department,
  FloorCode,
  Issue,
  IssueCategory,
  IssueEvent,
  IssueStatus,
  IssueUrgency,
  LocationDirectory,
  MapIssueMarker,
  NotificationItem,
  NotificationType,
  PlatformSettings,
  Profile,
  RegistrationRequest,
  RegistrationStatus,
  Room,
  RoomIssueSummary,
  RoomStatusLookup,
  RoomType,
  StudentComplaint,
  Technician,
  TechnicianSpecialty,
  TicketLookupResult,
} from '../src/types/campus.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DATA_DIR = path.resolve(__dirname, '../data');
export const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_PATH = path.resolve(DATA_DIR, 'campuscare.db');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    full_name TEXT,
    email TEXT,
    enrollment_no TEXT,
    phone TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS user_roles (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'worker', 'admin')),
    PRIMARY KEY (user_id, role)
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    token_hash TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS rooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL,
    floor TEXT NOT NULL,
    building TEXT NOT NULL,
    wing TEXT NOT NULL,
    width REAL NOT NULL,
    depth REAL NOT NULL,
    needs_review INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS technicians (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    specialty TEXT NOT NULL,
    phone TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    user_id TEXT REFERENCES users(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS counters (
    name TEXT PRIMARY KEY,
    value INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS issues (
    id TEXT PRIMARY KEY,
    ticket_id TEXT NOT NULL UNIQUE,
    room_id TEXT NOT NULL REFERENCES rooms(id),
    category TEXT NOT NULL,
    urgency TEXT NOT NULL CHECK (urgency IN ('low', 'medium', 'urgent')),
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    photo_urls TEXT NOT NULL DEFAULT '[]',
    completion_photo_urls TEXT NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'acknowledged', 'assigned', 'in_progress', 'completed', 'resolved')),
    reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    assigned_to TEXT REFERENCES technicians(id) ON DELETE SET NULL,
    is_demo INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT UNIQUE,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    resolved_at TEXT,
    verified_by TEXT REFERENCES users(id) ON DELETE SET NULL,
    verified_at TEXT,
    verification_note TEXT
  );

  CREATE TABLE IF NOT EXISTS issue_events (
    id TEXT PRIMARY KEY,
    issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
    status TEXT NOT NULL CHECK (status IN ('reported', 'acknowledged', 'assigned', 'in_progress', 'completed', 'resolved')),
    note TEXT,
    actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS complaints (
    id TEXT PRIMARY KEY,
    complaint_code TEXT NOT NULL UNIQUE,
    ticket_id TEXT,
    issue_id TEXT REFERENCES issues(id) ON DELETE SET NULL,
    room_id TEXT REFERENCES rooms(id) ON DELETE SET NULL,
    complaint_type TEXT NOT NULL CHECK (complaint_type IN ('false_completion', 'unresolved', 'partial_fix', 'other')),
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'under_review', 'resolved')),
    admin_response TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
  CREATE INDEX IF NOT EXISTS idx_issues_ticket ON issues(ticket_id);
  CREATE INDEX IF NOT EXISTS idx_issues_reporter ON issues(reporter_id);
  CREATE INDEX IF NOT EXISTS idx_issues_room ON issues(room_id);
  CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
  CREATE INDEX IF NOT EXISTS idx_issues_assigned ON issues(assigned_to);
  CREATE INDEX IF NOT EXISTS idx_issues_created ON issues(created_at);
  CREATE INDEX IF NOT EXISTS idx_events_issue ON issue_events(issue_id);
  CREATE INDEX IF NOT EXISTS idx_complaints_reporter ON complaints(reporter_id);
  CREATE INDEX IF NOT EXISTS idx_complaints_status ON complaints(status);
  CREATE INDEX IF NOT EXISTS idx_complaints_ticket ON complaints(ticket_id);
`);

function getTableSql(tableName: string): string {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(tableName) as { sql?: string } | undefined;
  return row?.sql ?? '';
}

function migrateExistingSchema(): void {
  const techSql = getTableSql('technicians');
  if (techSql && !techSql.includes('user_id')) {
    db.exec('ALTER TABLE technicians ADD COLUMN user_id TEXT REFERENCES users(id) ON DELETE SET NULL;');
  }

  const rolesSql = getTableSql('user_roles');
  if (rolesSql && !rolesSql.includes("'worker'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE user_roles_new (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK (role IN ('student', 'worker', 'admin')),
          PRIMARY KEY (user_id, role)
        );
        INSERT INTO user_roles_new (user_id, role) SELECT user_id, role FROM user_roles;
        DROP TABLE user_roles;
        ALTER TABLE user_roles_new RENAME TO user_roles;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  const issuesSql = getTableSql('issues');
  if (issuesSql && !issuesSql.includes("'completed'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE issues_new (
          id TEXT PRIMARY KEY,
          ticket_id TEXT NOT NULL UNIQUE,
          room_id TEXT NOT NULL REFERENCES rooms(id),
          category TEXT NOT NULL,
          urgency TEXT NOT NULL CHECK (urgency IN ('low', 'medium', 'urgent')),
          title TEXT NOT NULL,
          description TEXT NOT NULL,
          photo_urls TEXT NOT NULL DEFAULT '[]',
          status TEXT NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'acknowledged', 'assigned', 'in_progress', 'completed', 'resolved')),
          reporter_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          assigned_to TEXT REFERENCES technicians(id) ON DELETE SET NULL,
          is_demo INTEGER NOT NULL DEFAULT 0,
          idempotency_key TEXT UNIQUE,
          created_at TEXT NOT NULL,
          updated_at TEXT NOT NULL,
          resolved_at TEXT
        );
        INSERT INTO issues_new SELECT * FROM issues;
        DROP TABLE issues;
        ALTER TABLE issues_new RENAME TO issues;

        CREATE INDEX IF NOT EXISTS idx_issues_ticket ON issues(ticket_id);
        CREATE INDEX IF NOT EXISTS idx_issues_reporter ON issues(reporter_id);
        CREATE INDEX IF NOT EXISTS idx_issues_room ON issues(room_id);
        CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
        CREATE INDEX IF NOT EXISTS idx_issues_assigned ON issues(assigned_to);
        CREATE INDEX IF NOT EXISTS idx_issues_created ON issues(created_at);
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  const eventsSql = getTableSql('issue_events');
  if (eventsSql && !eventsSql.includes("'completed'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE issue_events_new (
          id TEXT PRIMARY KEY,
          issue_id TEXT NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
          status TEXT NOT NULL CHECK (status IN ('reported', 'acknowledged', 'assigned', 'in_progress', 'completed', 'resolved')),
          note TEXT,
          actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
          created_at TEXT NOT NULL
        );
        INSERT INTO issue_events_new SELECT * FROM issue_events;
        DROP TABLE issue_events;
        ALTER TABLE issue_events_new RENAME TO issue_events;

        CREATE INDEX IF NOT EXISTS idx_events_issue ON issue_events(issue_id);
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  const issueCols = new Set(
    (
      db.prepare('PRAGMA table_info(issues)').all() as Array<{ name: string }>
    ).map((col) => col.name),
  );
  if (issueCols.size > 0 && !issueCols.has('completion_photo_urls')) {
    db.exec("ALTER TABLE issues ADD COLUMN completion_photo_urls TEXT NOT NULL DEFAULT '[]';");
  }
  if (issueCols.size > 0 && !issueCols.has('verified_by')) {
    db.exec('ALTER TABLE issues ADD COLUMN verified_by TEXT REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (issueCols.size > 0 && !issueCols.has('verified_at')) {
    db.exec('ALTER TABLE issues ADD COLUMN verified_at TEXT;');
  }
  if (issueCols.size > 0 && !issueCols.has('verification_note')) {
    db.exec('ALTER TABLE issues ADD COLUMN verification_note TEXT;');
  }
  if (issueCols.size > 0 && !issueCols.has('assigned_faculty_id')) {
    db.exec('ALTER TABLE issues ADD COLUMN assigned_faculty_id TEXT REFERENCES users(id) ON DELETE SET NULL;');
  }
  if (issueCols.size > 0 && !issueCols.has('department_id')) {
    db.exec('ALTER TABLE issues ADD COLUMN department_id TEXT;');
  }

  // Ensure user_roles allows 'faculty' role safely
  const latestRolesSql = getTableSql('user_roles');
  if (latestRolesSql && !latestRolesSql.includes("'faculty'")) {
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec('BEGIN');
    try {
      db.exec(`
        CREATE TABLE user_roles_v2 (
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'worker', 'admin')),
          PRIMARY KEY (user_id, role)
        );
        INSERT INTO user_roles_v2 (user_id, role) SELECT user_id, role FROM user_roles;
        DROP TABLE user_roles;
        ALTER TABLE user_roles_v2 RENAME TO user_roles;
      `);
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  // Extend users with institute_id, account_status, and lockout tracking
  const userCols = new Set(
    (db.prepare('PRAGMA table_info(users)').all() as Array<{ name: string }>).map((c) => c.name),
  );
  if (userCols.size > 0 && !userCols.has('institute_id')) {
    db.exec('ALTER TABLE users ADD COLUMN institute_id TEXT;');
  }
  if (userCols.size > 0 && !userCols.has('account_status')) {
    db.exec("ALTER TABLE users ADD COLUMN account_status TEXT NOT NULL DEFAULT 'active';");
  }
  if (userCols.size > 0 && !userCols.has('failed_login_count')) {
    db.exec('ALTER TABLE users ADD COLUMN failed_login_count INTEGER NOT NULL DEFAULT 0;');
  }
  if (userCols.size > 0 && !userCols.has('locked_until')) {
    db.exec('ALTER TABLE users ADD COLUMN locked_until TEXT;');
  }

  // Extend profiles with institute_id, department_id, designation, updated_at
  const profileCols = new Set(
    (db.prepare('PRAGMA table_info(profiles)').all() as Array<{ name: string }>).map((c) => c.name),
  );
  if (profileCols.size > 0 && !profileCols.has('institute_id')) {
    db.exec('ALTER TABLE profiles ADD COLUMN institute_id TEXT;');
  }
  if (profileCols.size > 0 && !profileCols.has('department_id')) {
    db.exec('ALTER TABLE profiles ADD COLUMN department_id TEXT;');
  }
  if (profileCols.size > 0 && !profileCols.has('designation')) {
    db.exec('ALTER TABLE profiles ADD COLUMN designation TEXT;');
  }
  if (profileCols.size > 0 && !profileCols.has('updated_at')) {
    db.exec('ALTER TABLE profiles ADD COLUMN updated_at TEXT;');
  }

  // Backfill institute_id from enrollment_no where empty and unique
  db.exec(`
    UPDATE users
    SET institute_id = (
      SELECT UPPER(TRIM(p.enrollment_no))
      FROM profiles p
      WHERE p.id = users.id AND p.enrollment_no IS NOT NULL AND TRIM(p.enrollment_no) != ''
    )
    WHERE institute_id IS NULL
      AND EXISTS (
        SELECT 1 FROM profiles p
        WHERE p.id = users.id AND p.enrollment_no IS NOT NULL AND TRIM(p.enrollment_no) != ''
      )
      AND NOT EXISTS (
        SELECT 1 FROM users u2
        WHERE u2.id != users.id
          AND UPPER(u2.institute_id) = (
            SELECT UPPER(TRIM(p.enrollment_no)) FROM profiles p WHERE p.id = users.id
          )
      );
  `);

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_institute_id
      ON users(UPPER(institute_id))
      WHERE institute_id IS NOT NULL AND TRIM(institute_id) != '';

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      building TEXT,
      active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS auth_identities (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('google', 'local')),
      provider_subject TEXT NOT NULL,
      email TEXT NOT NULL,
      email_verified INTEGER NOT NULL DEFAULT 0,
      hosted_domain TEXT,
      linked_at TEXT NOT NULL,
      UNIQUE (provider, provider_subject)
    );

    CREATE TABLE IF NOT EXISTS registration_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      google_sub TEXT,
      email TEXT NOT NULL,
      hosted_domain TEXT,
      institute_id TEXT NOT NULL,
      full_name TEXT NOT NULL,
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_APPROVAL' CHECK (status IN ('PENDING_APPROVAL', 'APPROVED', 'REJECTED')),
      admin_note TEXT,
      reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_reg_pending_email
      ON registration_requests(LOWER(email))
      WHERE status = 'PENDING_APPROVAL';

    CREATE UNIQUE INDEX IF NOT EXISTS idx_reg_pending_institute_id
      ON registration_requests(UPPER(institute_id))
      WHERE status = 'PENDING_APPROVAL';

    CREATE TABLE IF NOT EXISTS announcements (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('general', 'maintenance', 'academic', 'safety', 'event')),
      audience TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all', 'students', 'faculty', 'staff')),
      pinned INTEGER NOT NULL DEFAULT 0,
      department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,
      author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      published_at TEXT NOT NULL,
      expires_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      type TEXT NOT NULL DEFAULT 'info' CHECK (type IN ('info', 'success', 'warning', 'complaint', 'registration', 'announcement')),
      link TEXT,
      read_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id TEXT,
      details_json TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      identifier TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'logged',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS platform_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_auth_identities_user ON auth_identities(user_id);
    CREATE INDEX IF NOT EXISTS idx_reg_requests_status ON registration_requests(status, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_announcements_audience ON announcements(audience, pinned DESC, published_at DESC);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_issues_faculty ON issues(assigned_faculty_id);
  `);

  // Extend sessions with last_seen_at for visibility
  const sessionCols = new Set(
    (db.prepare('PRAGMA table_info(sessions)').all() as Array<{ name: string }>).map((c) => c.name),
  );
  if (sessionCols.size > 0 && !sessionCols.has('last_seen_at')) {
    db.exec('ALTER TABLE sessions ADD COLUMN last_seen_at TEXT;');
  }

  // Admin-managed Campus Location Hierarchy (Buildings -> Floors -> Rooms/Labs)
  db.exec(`
    CREATE TABLE IF NOT EXISTS campus_buildings (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      code TEXT NOT NULL,
      description TEXT,
      category TEXT NOT NULL DEFAULT 'Academic Blocks',
      model_key TEXT,
      facilities_json TEXT NOT NULL DEFAULT '[]',
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS campus_floors (
      id TEXT PRIMARY KEY,
      building_id TEXT NOT NULL REFERENCES campus_buildings(id) ON DELETE RESTRICT,
      code TEXT NOT NULL CHECK (code IN ('GF', 'FF', 'OUTDOOR')),
      label TEXT NOT NULL,
      level_order INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE(building_id, code)
    );
  `);

  const roomCols = new Set(
    (db.prepare('PRAGMA table_info(rooms)').all() as Array<{ name: string }>).map((c) => c.name),
  );
  if (roomCols.size > 0) {
    if (!roomCols.has('building_id')) {
      db.exec('ALTER TABLE rooms ADD COLUMN building_id TEXT REFERENCES campus_buildings(id) ON DELETE SET NULL;');
    }
    if (!roomCols.has('floor_id')) {
      db.exec('ALTER TABLE rooms ADD COLUMN floor_id TEXT REFERENCES campus_floors(id) ON DELETE SET NULL;');
    }
    if (!roomCols.has('description')) {
      db.exec('ALTER TABLE rooms ADD COLUMN description TEXT;');
    }
    if (!roomCols.has('facilities_json')) {
      db.exec("ALTER TABLE rooms ADD COLUMN facilities_json TEXT NOT NULL DEFAULT '[]';");
    }
    if (!roomCols.has('is_active')) {
      db.exec('ALTER TABLE rooms ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1;');
    }
    if (!roomCols.has('updated_at')) {
      db.exec('ALTER TABLE rooms ADD COLUMN updated_at TEXT;');
    }
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_campus_floors_building ON campus_floors(building_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_rooms_building_id ON rooms(building_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_rooms_floor_id ON rooms(floor_id);');
  db.exec('CREATE INDEX IF NOT EXISTS idx_rooms_is_active ON rooms(is_active);');
}

migrateExistingSchema();

// ---------------------------------------------------------------------------
// Password & token cryptography
// ---------------------------------------------------------------------------

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || storedHash.startsWith('google_only:')) return false;
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const expected = Buffer.from(expectedHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// ---------------------------------------------------------------------------
// Initial Seed (Rooms, Technicians, Ticket Sequence, Demo Campus History)
// ---------------------------------------------------------------------------

function seedInitialData(): void {
  const upsertRoom = db.prepare(`
    INSERT INTO rooms (id, name, type, floor, building, wing, width, depth, needs_review)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      type = excluded.type,
      floor = excluded.floor,
      building = excluded.building,
      wing = excluded.wing,
      width = excluded.width,
      depth = excluded.depth,
      needs_review = excluded.needs_review
  `);

  db.exec('BEGIN');
  try {
    for (const r of CAMPUS_ROOMS) {
      upsertRoom.run(
        r.id,
        r.name,
        r.type,
        r.floor,
        r.building,
        r.wing,
        r.width,
        r.depth,
        r.needs_review ? 1 : 0,
      );
    }

    syncLocationHierarchyFromRooms();

    const techCountRow = db.prepare('SELECT COUNT(*) AS count FROM technicians').get() as {
      count: number;
    };
    if (techCountRow.count === 0) {
      const insertTech = db.prepare(`
        INSERT INTO technicians (id, name, specialty, phone, active, user_id)
        VALUES (?, ?, ?, ?, 1, NULL)
      `);
      insertTech.run('tech-01', 'Rajesh Verma', 'electrical', '+91-98260-11401');
      insertTech.run('tech-02', 'Ankit Tiwari', 'it_network', '+91-98260-11402');
      insertTech.run('tech-03', 'Suresh Kushwah', 'plumbing', '+91-98260-11403');
      insertTech.run('tech-04', 'Manoj Parmar', 'carpentry', '+91-98260-11404');
      insertTech.run('tech-05', 'Deepak Sharma', 'ac', '+91-98260-11405');
    }

    db.prepare(`
      INSERT INTO counters (name, value)
      VALUES ('ticket_seq', 2047)
      ON CONFLICT(name) DO NOTHING
    `).run();

    db.prepare(`
      INSERT INTO counters (name, value)
      VALUES ('complaint_seq', 1000)
      ON CONFLICT(name) DO NOTHING
    `).run();

    // Seed MITS Gwalior engineering & administrative departments (reference catalog)
    const upsertDept = db.prepare(`
      INSERT INTO departments (id, code, name, building, active)
      VALUES (?, ?, ?, ?, 1)
      ON CONFLICT(id) DO UPDATE SET
        code = excluded.code,
        name = excluded.name,
        building = excluded.building
    `);
    const departments: Array<[string, string, string, string]> = [
      ['dept-cs', 'CSE', 'Computer Science & Engineering', 'Institute Building'],
      ['dept-it', 'IT', 'Information Technology', 'Institute Building'],
      ['dept-ec', 'ECE', 'Electronics Engineering', 'Institute Building'],
      ['dept-ee', 'EE', 'Electrical Engineering', 'Institute Building'],
      ['dept-me', 'ME', 'Mechanical Engineering', 'Institute Building'],
      ['dept-ce', 'CE', 'Civil Engineering', 'Institute Building'],
      ['dept-ch', 'CHE', 'Chemical Engineering', 'Institute Building'],
      ['dept-arch', 'ARCH', 'Architecture', 'Institute Building'],
      ['dept-mba', 'MBA', 'Management Studies (MBA)', 'MBA Block'],
      ['dept-ai', 'AIML', 'Artificial Intelligence & Data Science', 'Institute Building'],
      ['dept-admin', 'EST', 'Campus Estates & Maintenance', 'Institute Building'],
    ];
    for (const [id, code, name, building] of departments) {
      upsertDept.run(id, code, name, building);
    }

    // Seed default non-secret platform settings
    const nowIso = new Date().toISOString();
    const insertSetting = db.prepare(`
      INSERT INTO platform_settings (key, value, updated_at)
      VALUES (?, ?, ?)
      ON CONFLICT(key) DO NOTHING
    `);
    insertSetting.run('require_registration_approval', 'true', nowIso);
    insertSetting.run('maintenance_sla_hours', '48', nowIso);
    insertSetting.run('support_email', '', nowIso);
    insertSetting.run('campus_notice_banner', '', nowIso);
    insertSetting.run('allow_public_demo', 'true', nowIso);

    // Seed neutral operational announcements once when table is empty
    const annCount = db.prepare('SELECT COUNT(*) AS count FROM announcements').get() as { count: number };
    if (annCount.count === 0) {
      const insertAnn = db.prepare(`
        INSERT INTO announcements (
          id, title, body, category, audience, pinned, department_id, author_id, published_at, expires_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, NULL, ?, ?)
      `);
      insertAnn.run(
        'ann-default-sla',
        'CampusCare Maintenance Desk Operating Hours & SLA',
        'Reports logged through CampusCare are triaged during campus working hours (09:00–17:30 IST). Urgent electrical, water, or safety issues receive priority dispatch targeting resolution within 48 hours.',
        'maintenance',
        'all',
        1,
        nowIso,
        nowIso,
        nowIso,
      );
      insertAnn.run(
        'ann-default-verify',
        'Two-Step Verification for Completed Repairs',
        'When a maintenance worker finishes a repair, the ticket moves to Awaiting Verification until confirmed resolved by Estates Administration. If an issue persists, submit a follow-up from the Complaint Box.',
        'general',
        'all',
        0,
        nowIso,
        nowIso,
        nowIso,
      );
    }

    const issueCountRow = db.prepare('SELECT COUNT(*) AS count FROM issues').get() as {
      count: number;
    };
    if (issueCountRow.count === 0) {
      const demoRooms = [
        'FF-CR-105',
        'FF-SC-01',
        'GF-LAB-BEE',
        'GF-TOILET-BOYS',
        'FF-HALL-COLLOQ',
        'WS-MACHINE',
        'LIB-MAIN',
        'FF-LAB-DS1',
        'GF-CTR-CONCLAVE',
        'OUT-CANTEEN',
        'FF-CR-114',
        'GF-LAB-AI',
        'FF-TOILET-GIRLS',
        'MBA-MAIN',
        'GF-SC-02',
      ];
      const categories: IssueCategory[] = [
        'Projectors',
        'Wi-Fi',
        'Electrical',
        'Plumbing/Washroom',
        'AC',
        'Fans',
        'Lights',
        'Equipment',
        'Furniture',
        'Cleanliness',
      ];
      const urgencies: IssueUrgency[] = ['low', 'medium', 'medium', 'urgent'];
      const techIds = ['tech-01', 'tech-02', 'tech-03', 'tech-04', 'tech-05'];

      const insertIssue = db.prepare(`
        INSERT INTO issues (
          id, ticket_id, room_id, category, urgency, title, description,
          photo_urls, status, reporter_id, assigned_to, is_demo, idempotency_key,
          created_at, updated_at, resolved_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, '[]', ?, NULL, ?, 1, NULL, ?, ?, ?)
      `);
      const insertEvent = db.prepare(`
        INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at)
        VALUES (?, ?, ?, ?, NULL, ?)
      `);

      const now = Date.now();
      for (let i = 1; i <= 80; i++) {
        const ticketId = `CC-${1967 + i}`; // CC-1968 .. CC-2047
        const roomId = demoRooms[i % demoRooms.length];
        const category = categories[i % categories.length];
        const urgency = urgencies[i % urgencies.length];
        const status: IssueStatus =
          i <= 44
            ? 'resolved'
            : i <= 49
              ? 'completed'
              : i <= 60
                ? 'in_progress'
                : i <= 69
                  ? 'assigned'
                  : i <= 75
                    ? 'acknowledged'
                    : 'reported';
        const techId =
          status === 'assigned' ||
          status === 'in_progress' ||
          status === 'completed' ||
          status === 'resolved'
            ? techIds[i % techIds.length]
            : null;
        const createdMs = now - ((81 - i) * 4.1 * 3600 * 1000);
        const createdAt = new Date(createdMs).toISOString();
        const updatedAt = new Date(createdMs + 3 * 3600 * 1000).toISOString();
        const resolvedAt =
          status === 'resolved'
            ? new Date(createdMs + (4 + (i % 14)) * 3600 * 1000).toISOString()
            : null;

        const issueId = crypto.randomUUID();
        const title = `${category} service check in ${roomId}`;
        const description = `Campus inspection and student feedback logged for ${category.toLowerCase()} unit in ${roomId}.`;

        insertIssue.run(
          issueId,
          ticketId,
          roomId,
          category,
          urgency,
          title,
          description,
          status,
          techId,
          createdAt,
          resolvedAt ?? updatedAt,
          resolvedAt,
        );

        insertEvent.run(
          crypto.randomUUID(),
          issueId,
          'reported',
          'Ticket logged in CampusCare',
          createdAt,
        );

        if (status !== 'reported') {
          insertEvent.run(
            crypto.randomUUID(),
            issueId,
            status,
            status === 'resolved'
              ? 'Verified resolved by MITS Estates Admin'
              : status === 'completed'
                ? 'Marked completed by assigned worker; awaiting Admin verification'
                : 'Updated by maintenance desk',
            resolvedAt ?? updatedAt,
          );
        }
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

seedInitialData();

// ---------------------------------------------------------------------------
// Auth & User Queries
// ---------------------------------------------------------------------------

export interface AuthUserRecord {
  id: string;
  email: string;
  full_name: string | null;
  enrollment_no: string | null;
  institute_id: string | null;
  account_status: AccountStatus;
}

export interface SessionIdentity {
  user: AuthUserRecord;
  profile: Profile;
  roles: AppRole[];
  primaryRole: AppRole;
  isAdmin: boolean;
  isFaculty: boolean;
  isWorker: boolean;
  accountStatus: AccountStatus;
  linkedIdentities: AuthIdentitySummary[];
  pendingRegistration: RegistrationRequest | null;
  technician: Technician | null;
}

export function hasAnyAdmin(): boolean {
  const row = db
    .prepare("SELECT COUNT(*) AS count FROM user_roles WHERE role = 'admin'")
    .get() as { count: number };
  return row.count > 0;
}

export function getUserIdentityById(userId: string): SessionIdentity | null {
  const row = db
    .prepare(`
      SELECT
        u.id,
        u.email,
        u.institute_id,
        u.account_status,
        u.created_at,
        p.full_name,
        p.enrollment_no,
        p.department_id,
        d.name AS department_name,
        p.designation,
        p.phone,
        p.updated_at
      FROM users u
      LEFT JOIN profiles p ON p.id = u.id
      LEFT JOIN departments d ON d.id = p.department_id
      WHERE u.id = ?
    `)
    .get(userId) as
    | {
        id: string;
        email: string;
        institute_id: string | null;
        account_status: AccountStatus;
        created_at: string;
        full_name: string | null;
        enrollment_no: string | null;
        department_id: string | null;
        department_name: string | null;
        designation: string | null;
        phone: string | null;
        updated_at: string | null;
      }
    | undefined;

  if (!row) return null;

  const rolesRows = db
    .prepare('SELECT role FROM user_roles WHERE user_id = ?')
    .all(userId) as { role: AppRole }[];
  const roles: AppRole[] = rolesRows.length > 0 ? rolesRows.map((r) => r.role) : ['student'];
  const isAdmin = roles.includes('admin');
  const isFaculty = roles.includes('faculty');
  const isWorker = roles.includes('worker');
  const primaryRole: AppRole = isAdmin
    ? 'admin'
    : isFaculty
      ? 'faculty'
      : isWorker
        ? 'worker'
        : 'student';

  let technician: Technician | null = null;
  if (isWorker) {
    const techRow = db
      .prepare('SELECT id, name, specialty, phone, active, user_id FROM technicians WHERE user_id = ? AND active = 1')
      .get(userId) as
      | {
          id: string;
          name: string;
          specialty: TechnicianSpecialty;
          phone: string;
          active: number;
          user_id: string | null;
        }
      | undefined;

    if (techRow) {
      technician = {
        id: techRow.id,
        name: techRow.name,
        specialty: techRow.specialty,
        phone: techRow.phone,
        active: Boolean(techRow.active),
        user_id: techRow.user_id,
      };
    }
  }

  const identityRows = db
    .prepare(
      'SELECT provider, email, email_verified, hosted_domain, linked_at FROM auth_identities WHERE user_id = ? ORDER BY linked_at ASC',
    )
    .all(userId) as Array<{
    provider: 'google' | 'local';
    email: string;
    email_verified: number;
    hosted_domain: string | null;
    linked_at: string;
  }>;

  const linkedIdentities: AuthIdentitySummary[] = identityRows.map((idRow) => ({
    provider: idRow.provider,
    email: idRow.email,
    email_verified: Boolean(idRow.email_verified),
    hosted_domain: idRow.hosted_domain,
    linked_at: idRow.linked_at,
  }));

  const pendingRow = db
    .prepare(`
      SELECT
        rr.*,
        d.name AS department_name,
        rp.full_name AS reviewed_by_name
      FROM registration_requests rr
      LEFT JOIN departments d ON d.id = rr.department_id
      LEFT JOIN profiles rp ON rp.id = rr.reviewed_by
      WHERE rr.user_id = ?
      ORDER BY rr.created_at DESC
      LIMIT 1
    `)
    .get(userId) as RegistrationRequest | undefined;

  const accountStatus: AccountStatus =
    row.account_status === 'pending_approval' ||
    row.account_status === 'rejected' ||
    row.account_status === 'suspended'
      ? row.account_status
      : 'active';

  return {
    user: {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      enrollment_no: row.enrollment_no,
      institute_id: row.institute_id,
      account_status: accountStatus,
    },
    profile: {
      id: row.id,
      full_name: row.full_name,
      email: row.email,
      enrollment_no: row.enrollment_no,
      institute_id: row.institute_id,
      department_id: row.department_id,
      department_name: row.department_name,
      designation: row.designation,
      phone: row.phone,
      account_status: accountStatus,
      created_at: row.created_at,
      updated_at: row.updated_at,
    },
    roles,
    primaryRole,
    isAdmin,
    isFaculty,
    isWorker,
    accountStatus,
    linkedIdentities,
    pendingRegistration: pendingRow ?? null,
    technician,
  };
}

export function createUserAccount(params: {
  email: string;
  password: string;
  full_name: string;
  enrollment_no?: string | null;
  phone?: string | null;
  role: AppRole;
}): SessionIdentity {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: string } | undefined;

  if (existing) {
    throw new Error('An account with this email already exists.');
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(params.password);

  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
    ).run(id, normalizedEmail, passwordHash, now);

    db.prepare(
      'INSERT INTO profiles (id, full_name, email, enrollment_no, phone, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(
      id,
      params.full_name.trim(),
      normalizedEmail,
      params.enrollment_no?.trim() ?? null,
      params.phone?.trim() ?? null,
      now,
    );

    db.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)').run(id, params.role);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const identity = getUserIdentityById(id);
  if (!identity) {
    throw new Error('Failed to load newly created user.');
  }
  return identity;
}

export function registerWorkerAccount(params: {
  roster_technician_id?: string | null;
  full_name: string;
  specialty: TechnicianSpecialty;
  phone: string;
  email: string;
  password: string;
}): SessionIdentity {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existingEmail = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: string } | undefined;

  if (existingEmail) {
    throw new Error('An account with this email already exists.');
  }

  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const passwordHash = hashPassword(params.password);

  db.exec('BEGIN');
  try {
    let workerName = params.full_name.trim();
    let workerPhone = params.phone.trim();

    if (params.roster_technician_id) {
      const tech = db
        .prepare('SELECT id, name, phone, user_id FROM technicians WHERE id = ? AND active = 1')
        .get(params.roster_technician_id) as
        | { id: string; name: string; phone: string; user_id: string | null }
        | undefined;

      if (!tech) {
        throw new Error('Selected worker profile was not found in the roster.');
      }
      if (tech.user_id) {
        throw new Error('This worker profile is already claimed. Please sign in instead.');
      }

      workerName = tech.name;
      workerPhone = workerPhone || tech.phone;

      db.prepare(
        'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
      ).run(userId, normalizedEmail, passwordHash, now);

      db.prepare(
        'INSERT INTO profiles (id, full_name, email, enrollment_no, phone, created_at) VALUES (?, ?, ?, NULL, ?, ?)',
      ).run(userId, workerName, normalizedEmail, workerPhone, now);

      db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, 'worker')").run(userId);
      db.prepare('UPDATE technicians SET user_id = ? WHERE id = ?').run(userId, tech.id);
    } else {
      const newTechId = `tech-${crypto.randomUUID().slice(0, 8)}`;

      db.prepare(
        'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
      ).run(userId, normalizedEmail, passwordHash, now);

      db.prepare(
        'INSERT INTO profiles (id, full_name, email, enrollment_no, phone, created_at) VALUES (?, ?, ?, NULL, ?, ?)',
      ).run(userId, workerName, normalizedEmail, workerPhone, now);

      db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, 'worker')").run(userId);

      db.prepare(
        'INSERT INTO technicians (id, name, specialty, phone, active, user_id) VALUES (?, ?, ?, ?, 1, ?)',
      ).run(newTechId, workerName, params.specialty, workerPhone, userId);
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const identity = getUserIdentityById(userId);
  if (!identity) {
    throw new Error('Failed to load newly created worker account.');
  }
  return identity;
}

export function verifyUserCredentials(email: string, password: string): SessionIdentity | null {
  const normalizedEmail = email.trim().toLowerCase();
  const row = db
    .prepare('SELECT id, password_hash FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: string; password_hash: string } | undefined;

  if (!row) return null;
  if (!verifyPassword(password, row.password_hash)) return null;

  return getUserIdentityById(row.id);
}

export function ensureAdminForPasscodeLogin(email: string): SessionIdentity {
  const normalizedEmail = email.trim().toLowerCase();
  const existing = db
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(normalizedEmail) as { id: string } | undefined;

  if (existing) {
    db.prepare(
      "INSERT INTO user_roles (user_id, role) VALUES (?, 'admin') ON CONFLICT DO NOTHING",
    ).run(existing.id);
    const identity = getUserIdentityById(existing.id);
    if (!identity) {
      throw new Error('Unable to load staff profile.');
    }
    return identity;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const placeholderHash = hashPassword(crypto.randomBytes(32).toString('hex'));
  const staffName = normalizedEmail.split('@')[0] || 'Estates Staff';

  db.exec('BEGIN');
  try {
    db.prepare(
      'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
    ).run(id, normalizedEmail, placeholderHash, now);
    db.prepare(
      'INSERT INTO profiles (id, full_name, email, enrollment_no, phone, created_at) VALUES (?, ?, ?, NULL, NULL, ?)',
    ).run(id, staffName, normalizedEmail, now);
    db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, 'admin')").run(id);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const identity = getUserIdentityById(id);
  if (!identity) {
    throw new Error('Unable to provision staff session.');
  }
  return identity;
}

export function createUserSession(userId: string): { token: string; expiresAt: string } {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare(
    'INSERT INTO sessions (id, token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)',
  ).run(crypto.randomUUID(), tokenHash, userId, expiresAt, now.toISOString());

  return { token, expiresAt };
}

export function getSessionIdentityByToken(token: string): SessionIdentity | null {
  if (!token) return null;
  const tokenHash = hashSessionToken(token);
  const row = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { user_id: string; expires_at: string } | undefined;

  if (!row) return null;

  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }

  try {
    db.prepare('UPDATE sessions SET last_seen_at = ? WHERE token_hash = ?').run(
      new Date().toISOString(),
      tokenHash,
    );
  } catch {
    // non-fatal telemetry update
  }

  return getUserIdentityById(row.user_id);
}

export function deleteSessionByToken(token: string): void {
  if (!token) return;
  const tokenHash = hashSessionToken(token);
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

// ---------------------------------------------------------------------------
// Rooms & Technicians Queries
// ---------------------------------------------------------------------------

function slugifyLocationId(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'loc';
}

function defaultBuildingCategory(name: string): BuildingCategory {
  const n = name.toLowerCase();
  if (n.includes('hostel')) return 'Hostels';
  if (n.includes('canteen') || n.includes('food')) return 'Food Courts';
  if (n.includes('sport') || n.includes('court') || n.includes('ground') || n.includes('gym')) {
    return 'Sports Facilities';
  }
  if (n.includes('admin') || n.includes('gate') || n.includes('library')) {
    return 'Administrative Buildings';
  }
  return 'Academic Blocks';
}

function defaultBuildingCode(name: string): string {
  const words = name.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase();
  return words.slice(0, 3).map((w) => w[0]).join('').toUpperCase();
}

function defaultModelKey(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('institute')) return 'main-building';
  if (n.includes('library')) return 'library';
  if (n.includes('electrical') || n.includes('mechanical') || n.includes('civil') || n.includes('electronic')) {
    return 'main-building';
  }
  if (n.includes('outdoor') || n.includes('ground') || n.includes('gate') || n.includes('court')) {
    return 'stage-ground';
  }
  return slugifyLocationId(name);
}

function floorLabelFromCode(code: FloorCode): { label: string; order: number } {
  if (code === 'GF') return { label: 'Ground Floor', order: 0 };
  if (code === 'FF') return { label: 'First Floor', order: 1 };
  return { label: 'Outdoor / Grounds', order: -1 };
}

function parseFacilitiesJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function syncLocationHierarchyFromRooms(): void {
  const now = new Date().toISOString();
  const distinctBuildings = db
    .prepare('SELECT DISTINCT building FROM rooms ORDER BY building ASC')
    .all() as Array<{ building: string }>;

  const insertBuilding = db.prepare(`
    INSERT INTO campus_buildings (
      id, name, code, description, category, model_key, facilities_json, is_active, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, '[]', 1, ?, ?, ?)
    ON CONFLICT(name) DO NOTHING
  `);

  distinctBuildings.forEach((row, idx) => {
    const name = row.building?.trim();
    if (!name) return;
    const id = `bldg-${slugifyLocationId(name)}`;
    insertBuilding.run(
      id,
      name,
      defaultBuildingCode(name),
      `Campus zone derived from MITS Gwalior ${name} directory.`,
      defaultBuildingCategory(name),
      defaultModelKey(name),
      idx * 10,
      now,
      now,
    );
  });

  const buildingByName = new Map<string, string>();
  const allBuildings = db
    .prepare('SELECT id, name FROM campus_buildings')
    .all() as Array<{ id: string; name: string }>;
  for (const b of allBuildings) {
    buildingByName.set(b.name, b.id);
  }

  const distinctFloors = db
    .prepare('SELECT DISTINCT building, floor FROM rooms ORDER BY building ASC, floor ASC')
    .all() as Array<{ building: string; floor: FloorCode }>;

  const insertFloor = db.prepare(`
    INSERT INTO campus_floors (
      id, building_id, code, label, level_order, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
    ON CONFLICT(building_id, code) DO NOTHING
  `);

  for (const row of distinctFloors) {
    const buildingId = buildingByName.get(row.building);
    if (!buildingId) continue;
    const floorId = `flr-${slugifyLocationId(row.building)}-${row.floor.toLowerCase()}`;
    const meta = floorLabelFromCode(row.floor);
    insertFloor.run(floorId, buildingId, row.floor, meta.label, meta.order, now, now);
  }

  const floorByKey = new Map<string, string>();
  const allFloors = db
    .prepare('SELECT id, building_id, code FROM campus_floors')
    .all() as Array<{ id: string; building_id: string; code: FloorCode }>;
  for (const f of allFloors) {
    floorByKey.set(`${f.building_id}::${f.code}`, f.id);
  }

  const unlinkedRooms = db
    .prepare('SELECT id, building, floor FROM rooms WHERE building_id IS NULL OR floor_id IS NULL')
    .all() as Array<{ id: string; building: string; floor: FloorCode }>;

  const linkRoom = db.prepare(
    'UPDATE rooms SET building_id = ?, floor_id = ?, updated_at = COALESCE(updated_at, ?) WHERE id = ?',
  );
  for (const r of unlinkedRooms) {
    const bId = buildingByName.get(r.building);
    if (!bId) continue;
    const fId = floorByKey.get(`${bId}::${r.floor}`) ?? null;
    linkRoom.run(bId, fId, now, r.id);
  }
}

export function listRooms(includeInactive = false): Room[] {
  const whereClause = includeInactive
    ? ''
    : `WHERE COALESCE(r.is_active, 1) = 1
       AND (cb.id IS NULL OR cb.is_active = 1)
       AND (cf.id IS NULL OR cf.is_active = 1)`;

  const rows = db
    .prepare(`
      SELECT r.*
      FROM rooms r
      LEFT JOIN campus_buildings cb ON cb.id = r.building_id
      LEFT JOIN campus_floors cf ON cf.id = r.floor_id
      ${whereClause}
      ORDER BY r.building ASC, r.id ASC
    `)
    .all() as Array<{
    id: string;
    name: string;
    type: Room['type'];
    floor: Room['floor'];
    building: string;
    wing: string;
    width: number;
    depth: number;
    needs_review: number;
    building_id: string | null;
    floor_id: string | null;
    description: string | null;
    facilities_json: string | null;
    is_active: number | null;
    updated_at: string | null;
  }>;

  const localBounds = new Map(CAMPUS_ROOMS.map((r) => [r.id, r.svgBounds]));

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    type: row.type,
    floor: row.floor,
    building: row.building,
    wing: row.wing,
    width: Number(row.width),
    depth: Number(row.depth),
    needs_review: Boolean(row.needs_review),
    svgBounds: localBounds.get(row.id),
    building_id: row.building_id,
    floor_id: row.floor_id,
    description: row.description,
    facilities: parseFacilitiesJson(row.facilities_json),
    is_active: row.is_active === null ? true : Boolean(row.is_active),
    updated_at: row.updated_at,
  }));
}

export function getLocationDirectory(includeInactive = false): LocationDirectory {
  const bWhere = includeInactive ? '' : 'WHERE cb.is_active = 1';
  const fWhere = includeInactive ? '' : 'WHERE cf.is_active = 1 AND cb.is_active = 1';

  const buildingRows = db
    .prepare(`
      SELECT
        cb.*,
        (SELECT COUNT(*) FROM campus_floors f WHERE f.building_id = cb.id ${includeInactive ? '' : 'AND f.is_active = 1'}) AS floor_count,
        (SELECT COUNT(*) FROM rooms r WHERE r.building_id = cb.id ${includeInactive ? '' : 'AND COALESCE(r.is_active, 1) = 1'}) AS room_count,
        (SELECT COUNT(*) FROM issues i JOIN rooms r2 ON r2.id = i.room_id WHERE r2.building_id = cb.id AND i.is_demo = 0 AND i.status != 'resolved') AS open_issue_count
      FROM campus_buildings cb
      ${bWhere}
      ORDER BY cb.sort_order ASC, cb.name ASC
    `)
    .all() as Array<{
    id: string;
    name: string;
    code: string;
    description: string | null;
    category: BuildingCategory;
    model_key: string | null;
    facilities_json: string;
    is_active: number;
    sort_order: number;
    floor_count: number;
    room_count: number;
    open_issue_count: number;
    created_at: string;
    updated_at: string;
  }>;

  const buildings: CampusBuilding[] = buildingRows.map((b) => ({
    id: b.id,
    name: b.name,
    code: b.code,
    description: b.description,
    category: b.category,
    model_key: b.model_key,
    facilities: parseFacilitiesJson(b.facilities_json),
    is_active: Boolean(b.is_active),
    sort_order: Number(b.sort_order),
    floor_count: Number(b.floor_count ?? 0),
    room_count: Number(b.room_count ?? 0),
    open_issue_count: Number(b.open_issue_count ?? 0),
    created_at: b.created_at,
    updated_at: b.updated_at,
  }));

  const floorRows = db
    .prepare(`
      SELECT
        cf.*,
        cb.name AS building_name,
        (SELECT COUNT(*) FROM rooms r WHERE r.floor_id = cf.id ${includeInactive ? '' : 'AND COALESCE(r.is_active, 1) = 1'}) AS room_count
      FROM campus_floors cf
      JOIN campus_buildings cb ON cb.id = cf.building_id
      ${fWhere}
      ORDER BY cb.sort_order ASC, cb.name ASC, cf.level_order ASC, cf.code ASC
    `)
    .all() as Array<{
    id: string;
    building_id: string;
    building_name: string;
    code: FloorCode;
    label: string;
    level_order: number;
    is_active: number;
    room_count: number;
    created_at: string;
    updated_at: string;
  }>;

  const floors: CampusFloor[] = floorRows.map((f) => ({
    id: f.id,
    building_id: f.building_id,
    building_name: f.building_name,
    code: f.code,
    label: f.label,
    level_order: Number(f.level_order),
    is_active: Boolean(f.is_active),
    room_count: Number(f.room_count ?? 0),
    created_at: f.created_at,
    updated_at: f.updated_at,
  }));

  const rooms = listRooms(includeInactive);
  return { buildings, floors, rooms };
}

export function getRoomStatusLookup(roomId: string): RoomStatusLookup | null {
  const row = db
    .prepare(`
      SELECT
        r.*,
        cb.id AS cb_id, cb.name AS cb_name, cb.code AS cb_code, cb.description AS cb_desc,
        cb.category AS cb_category, cb.model_key AS cb_model_key, cb.facilities_json AS cb_facilities,
        cb.is_active AS cb_active, cb.sort_order AS cb_sort, cb.created_at AS cb_created, cb.updated_at AS cb_updated,
        cf.id AS cf_id, cf.building_id AS cf_building_id, cf.code AS cf_code, cf.label AS cf_label,
        cf.level_order AS cf_level, cf.is_active AS cf_active, cf.created_at AS cf_created, cf.updated_at AS cf_updated
      FROM rooms r
      LEFT JOIN campus_buildings cb ON cb.id = r.building_id
      LEFT JOIN campus_floors cf ON cf.id = r.floor_id
      WHERE r.id = ?
    `)
    .get(roomId) as Record<string, unknown> | undefined;

  if (!row) return null;

  const localBounds = new Map(CAMPUS_ROOMS.map((r) => [r.id, r.svgBounds]));
  const roomActive = row.is_active === null || row.is_active === undefined ? true : Boolean(row.is_active);
  const bActive = row.cb_id ? Boolean(row.cb_active) : true;
  const fActive = row.cf_id ? Boolean(row.cf_active) : true;

  const room: Room = {
    id: String(row.id),
    name: String(row.name),
    type: row.type as RoomType,
    floor: row.floor as FloorCode,
    building: String(row.building),
    wing: String(row.wing),
    width: Number(row.width),
    depth: Number(row.depth),
    needs_review: Boolean(row.needs_review),
    svgBounds: localBounds.get(String(row.id)),
    building_id: (row.building_id as string | null) ?? null,
    floor_id: (row.floor_id as string | null) ?? null,
    description: (row.description as string | null) ?? null,
    facilities: parseFacilitiesJson(row.facilities_json as string | null),
    is_active: roomActive,
    updated_at: (row.updated_at as string | null) ?? null,
  };

  const building: CampusBuilding | null = row.cb_id
    ? {
        id: String(row.cb_id),
        name: String(row.cb_name),
        code: String(row.cb_code),
        description: (row.cb_desc as string | null) ?? null,
        category: row.cb_category as BuildingCategory,
        model_key: (row.cb_model_key as string | null) ?? null,
        facilities: parseFacilitiesJson(row.cb_facilities as string | null),
        is_active: Boolean(row.cb_active),
        sort_order: Number(row.cb_sort ?? 0),
        created_at: String(row.cb_created),
        updated_at: String(row.cb_updated),
      }
    : null;

  const floor: CampusFloor | null = row.cf_id
    ? {
        id: String(row.cf_id),
        building_id: String(row.cf_building_id),
        code: row.cf_code as FloorCode,
        label: String(row.cf_label),
        level_order: Number(row.cf_level ?? 0),
        is_active: Boolean(row.cf_active),
        created_at: String(row.cf_created),
        updated_at: String(row.cf_updated),
      }
    : null;

  return {
    room,
    building,
    floor,
    isActive: roomActive && bActive && fActive,
  };
}

export function createCampusBuilding(input: {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  category: BuildingCategory;
  model_key?: string | null;
  facilities?: string[];
  sort_order?: number;
  is_active?: boolean;
}): CampusBuilding {
  const existing = db
    .prepare('SELECT id, name FROM campus_buildings WHERE id = ? OR lower(name) = lower(?)')
    .get(input.id, input.name) as { id: string; name: string } | undefined;
  if (existing) {
    throw new Error(
      existing.id === input.id
        ? `A building with ID "${input.id}" already exists.`
        : `A building named "${input.name}" already exists.`,
    );
  }
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO campus_buildings (
      id, name, code, description, category, model_key, facilities_json, is_active, sort_order, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    input.id,
    input.name.trim(),
    input.code.trim().toUpperCase(),
    input.description?.trim() || null,
    input.category,
    input.model_key?.trim() || null,
    JSON.stringify(input.facilities ?? []),
    input.is_active === false ? 0 : 1,
    input.sort_order ?? 100,
    now,
    now,
  );

  const created = getLocationDirectory(true).buildings.find((b) => b.id === input.id);
  if (!created) throw new Error('Failed to load created building.');
  return created;
}

export function updateCampusBuilding(
  id: string,
  patch: Partial<{
    name: string;
    code: string;
    description: string | null;
    category: BuildingCategory;
    model_key: string | null;
    facilities: string[];
    sort_order: number;
    is_active: boolean;
  }>,
): CampusBuilding {
  const current = db
    .prepare('SELECT * FROM campus_buildings WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!current) {
    throw new Error('Building not found.');
  }

  const nextName = patch.name !== undefined ? patch.name.trim() : String(current.name);
  if (nextName.toLowerCase() !== String(current.name).toLowerCase()) {
    const dup = db
      .prepare('SELECT id FROM campus_buildings WHERE lower(name) = lower(?) AND id != ?')
      .get(nextName, id) as { id: string } | undefined;
    if (dup) throw new Error(`Another building named "${nextName}" already exists.`);
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE campus_buildings SET
        name = ?,
        code = ?,
        description = ?,
        category = ?,
        model_key = ?,
        facilities_json = ?,
        sort_order = ?,
        is_active = ?,
        updated_at = ?
      WHERE id = ?
    `).run(
      nextName,
      patch.code !== undefined ? patch.code.trim().toUpperCase() : String(current.code),
      patch.description !== undefined ? (patch.description?.trim() || null) : (current.description as string | null),
      patch.category !== undefined ? patch.category : String(current.category),
      patch.model_key !== undefined ? (patch.model_key?.trim() || null) : (current.model_key as string | null),
      patch.facilities !== undefined ? JSON.stringify(patch.facilities) : String(current.facilities_json ?? '[]'),
      patch.sort_order !== undefined ? patch.sort_order : Number(current.sort_order ?? 0),
      patch.is_active !== undefined ? (patch.is_active ? 1 : 0) : Number(current.is_active ?? 1),
      now,
      id,
    );

    if (nextName !== String(current.name)) {
      db.prepare('UPDATE rooms SET building = ?, updated_at = ? WHERE building_id = ?').run(nextName, now, id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = getLocationDirectory(true).buildings.find((b) => b.id === id);
  if (!updated) throw new Error('Building not found after update.');
  return updated;
}

export function createCampusFloor(input: {
  id: string;
  building_id: string;
  code: FloorCode;
  label: string;
  level_order?: number;
  is_active?: boolean;
}): CampusFloor {
  const building = db
    .prepare('SELECT id FROM campus_buildings WHERE id = ?')
    .get(input.building_id) as { id: string } | undefined;
  if (!building) throw new Error('Selected parent building was not found.');

  const existing = db
    .prepare('SELECT id FROM campus_floors WHERE id = ? OR (building_id = ? AND code = ?)')
    .get(input.id, input.building_id, input.code) as { id: string } | undefined;
  if (existing) {
    throw new Error(
      existing.id === input.id
        ? `A floor with ID "${input.id}" already exists.`
        : `Floor code "${input.code}" already exists in this building.`,
    );
  }

  const now = new Date().toISOString();
  const meta = floorLabelFromCode(input.code);
  db.prepare(`
    INSERT INTO campus_floors (id, building_id, code, label, level_order, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    input.id,
    input.building_id,
    input.code,
    input.label.trim(),
    input.level_order ?? meta.order,
    input.is_active === false ? 0 : 1,
    now,
    now,
  );

  const created = getLocationDirectory(true).floors.find((f) => f.id === input.id);
  if (!created) throw new Error('Failed to load created floor.');
  return created;
}

export function updateCampusFloor(
  id: string,
  patch: Partial<{
    code: FloorCode;
    label: string;
    level_order: number;
    is_active: boolean;
  }>,
): CampusFloor {
  const current = db
    .prepare('SELECT * FROM campus_floors WHERE id = ?')
    .get(id) as Record<string, unknown> | undefined;
  if (!current) throw new Error('Floor not found.');

  const nextCode = (patch.code ?? current.code) as FloorCode;
  if (nextCode !== current.code) {
    const dup = db
      .prepare('SELECT id FROM campus_floors WHERE building_id = ? AND code = ? AND id != ?')
      .get(current.building_id as string, nextCode, id) as { id: string } | undefined;
    if (dup) throw new Error(`Floor code "${nextCode}" already exists in this building.`);
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE campus_floors SET code = ?, label = ?, level_order = ?, is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(
      nextCode,
      patch.label !== undefined ? patch.label.trim() : String(current.label),
      patch.level_order !== undefined ? patch.level_order : Number(current.level_order ?? 0),
      patch.is_active !== undefined ? (patch.is_active ? 1 : 0) : Number(current.is_active ?? 1),
      now,
      id,
    );
    if (nextCode !== current.code) {
      db.prepare('UPDATE rooms SET floor = ?, updated_at = ? WHERE floor_id = ?').run(nextCode, now, id);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = getLocationDirectory(true).floors.find((f) => f.id === id);
  if (!updated) throw new Error('Floor not found after update.');
  return updated;
}

export function createCampusRoom(input: {
  id: string;
  name: string;
  type: RoomType;
  building_id: string;
  floor_id: string;
  wing: string;
  width?: number;
  depth?: number;
  description?: string | null;
  facilities?: string[];
  is_active?: boolean;
}): Room {
  const existing = db.prepare('SELECT id FROM rooms WHERE id = ?').get(input.id) as { id: string } | undefined;
  if (existing) {
    throw new Error(`A room or location with ID "${input.id}" already exists.`);
  }

  const building = db
    .prepare('SELECT id, name FROM campus_buildings WHERE id = ?')
    .get(input.building_id) as { id: string; name: string } | undefined;
  if (!building) throw new Error('Selected parent building was not found.');

  const floor = db
    .prepare('SELECT id, building_id, code FROM campus_floors WHERE id = ?')
    .get(input.floor_id) as { id: string; building_id: string; code: FloorCode } | undefined;
  if (!floor || floor.building_id !== building.id) {
    throw new Error('Selected floor does not belong to the chosen building.');
  }

  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO rooms (
      id, name, type, floor, building, wing, width, depth, needs_review,
      building_id, floor_id, description, facilities_json, is_active, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?)
  `).run(
    input.id,
    input.name.trim(),
    input.type,
    floor.code,
    building.name,
    input.wing.trim(),
    input.width ?? 10,
    input.depth ?? 8,
    building.id,
    floor.id,
    input.description?.trim() || null,
    JSON.stringify(input.facilities ?? []),
    input.is_active === false ? 0 : 1,
    now,
  );

  const created = listRooms(true).find((r) => r.id === input.id);
  if (!created) throw new Error('Failed to load created room.');
  return created;
}

export function updateCampusRoom(
  id: string,
  patch: Partial<{
    name: string;
    type: RoomType;
    building_id: string;
    floor_id: string;
    wing: string;
    width: number;
    depth: number;
    description: string | null;
    facilities: string[];
    is_active: boolean;
  }>,
): Room {
  const current = db.prepare('SELECT * FROM rooms WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!current) throw new Error('Room or location not found.');

  let nextBuildingId = patch.building_id ?? (current.building_id as string | null);
  let nextBuildingName = String(current.building);
  let nextFloorId = patch.floor_id ?? (current.floor_id as string | null);
  let nextFloorCode = current.floor as FloorCode;

  if (nextBuildingId) {
    const b = db
      .prepare('SELECT id, name FROM campus_buildings WHERE id = ?')
      .get(nextBuildingId) as { id: string; name: string } | undefined;
    if (!b) throw new Error('Selected parent building was not found.');
    nextBuildingName = b.name;
    nextBuildingId = b.id;
  }

  if (nextFloorId) {
    const f = db
      .prepare('SELECT id, building_id, code FROM campus_floors WHERE id = ?')
      .get(nextFloorId) as { id: string; building_id: string; code: FloorCode } | undefined;
    if (!f) throw new Error('Selected parent floor was not found.');
    if (nextBuildingId && f.building_id !== nextBuildingId) {
      throw new Error('Selected floor does not belong to the chosen building.');
    }
    nextFloorCode = f.code;
  }

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE rooms SET
      name = ?,
      type = ?,
      floor = ?,
      building = ?,
      wing = ?,
      width = ?,
      depth = ?,
      building_id = ?,
      floor_id = ?,
      description = ?,
      facilities_json = ?,
      is_active = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    patch.name !== undefined ? patch.name.trim() : String(current.name),
    patch.type !== undefined ? patch.type : String(current.type),
    nextFloorCode,
    nextBuildingName,
    patch.wing !== undefined ? patch.wing.trim() : String(current.wing),
    patch.width !== undefined ? patch.width : Number(current.width),
    patch.depth !== undefined ? patch.depth : Number(current.depth),
    nextBuildingId,
    nextFloorId,
    patch.description !== undefined ? (patch.description?.trim() || null) : (current.description as string | null),
    patch.facilities !== undefined ? JSON.stringify(patch.facilities) : String(current.facilities_json ?? '[]'),
    patch.is_active !== undefined ? (patch.is_active ? 1 : 0) : Number(current.is_active ?? 1),
    now,
    id,
  );

  const updated = listRooms(true).find((r) => r.id === id);
  if (!updated) throw new Error('Room not found after update.');
  return updated;
}

export function listTechnicians(): Technician[] {
  const rows = db
    .prepare('SELECT * FROM technicians WHERE active = 1 ORDER BY name ASC')
    .all() as Array<{
    id: string;
    name: string;
    specialty: Technician['specialty'];
    phone: string;
    active: number;
    user_id: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    specialty: r.specialty,
    phone: r.phone,
    active: Boolean(r.active),
    user_id: r.user_id,
    claimed: Boolean(r.user_id),
  }));
}

export function listWorkerRosterForClaim(): Array<Pick<Technician, 'id' | 'name' | 'specialty' | 'claimed'>> {
  const rows = db
    .prepare('SELECT id, name, specialty, user_id FROM technicians WHERE active = 1 ORDER BY name ASC')
    .all() as Array<{
    id: string;
    name: string;
    specialty: Technician['specialty'];
    user_id: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    specialty: r.specialty,
    claimed: Boolean(r.user_id),
  }));
}

// ---------------------------------------------------------------------------
// Issue Mapping & Queries
// ---------------------------------------------------------------------------

interface JoinedIssueRow {
  id: string;
  ticket_id: string;
  room_id: string;
  category: IssueCategory;
  urgency: IssueUrgency;
  title: string;
  description: string;
  photo_urls: string;
  completion_photo_urls: string | null;
  status: IssueStatus;
  reporter_id: string | null;
  assigned_to: string | null;
  assigned_faculty_id: string | null;
  assigned_faculty_name: string | null;
  department_id: string | null;
  assigned_at: string | null;
  is_demo: number;
  idempotency_key: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  verified_by: string | null;
  verified_at: string | null;
  verification_note: string | null;
  verifier_name: string | null;
  room_name: string | null;
  room_type: Room['type'] | null;
  room_floor: Room['floor'] | null;
  room_building: string | null;
  room_wing: string | null;
  room_width: number | null;
  room_depth: number | null;
  room_needs_review: number | null;
  tech_name: string | null;
  tech_specialty: Technician['specialty'] | null;
  tech_phone: string | null;
  tech_active: number | null;
  reporter_name: string | null;
  reporter_email: string | null;
  reporter_enrollment_no: string | null;
  reporter_institute_id: string | null;
}

const ISSUE_JOIN_SELECT = `
  SELECT
    i.*,
    (SELECT MAX(e.created_at) FROM issue_events e WHERE e.issue_id = i.id AND e.status = 'assigned') AS assigned_at,
    vp.full_name AS verifier_name,
    fp.full_name AS assigned_faculty_name,
    r.name AS room_name,
    r.type AS room_type,
    r.floor AS room_floor,
    r.building AS room_building,
    r.wing AS room_wing,
    r.width AS room_width,
    r.depth AS room_depth,
    r.needs_review AS room_needs_review,
    t.name AS tech_name,
    t.specialty AS tech_specialty,
    t.phone AS tech_phone,
    t.active AS tech_active,
    p.full_name AS reporter_name,
    p.email AS reporter_email,
    p.enrollment_no AS reporter_enrollment_no,
    p.institute_id AS reporter_institute_id
  FROM issues i
  LEFT JOIN profiles vp ON vp.id = i.verified_by
  LEFT JOIN profiles fp ON fp.id = i.assigned_faculty_id
  LEFT JOIN rooms r ON r.id = i.room_id
  LEFT JOIN technicians t ON t.id = i.assigned_to
  LEFT JOIN profiles p ON p.id = i.reporter_id
`;

const SVG_BOUNDS_BY_ROOM = new Map(CAMPUS_ROOMS.map((r) => [r.id, r.svgBounds]));

function parsePhotoJson(raw: string | null | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((u): u is string => typeof u === 'string');
    }
  } catch {
    // ignore malformed JSON
  }
  return [];
}

function mapJoinedIssue(row: JoinedIssueRow, includeReporterPii = false): Issue {
  const photos = parsePhotoJson(row.photo_urls);
  const completionPhotos = parsePhotoJson(row.completion_photo_urls);

  return {
    id: row.id,
    ticket_id: row.ticket_id,
    room_id: row.room_id,
    category: row.category,
    urgency: row.urgency,
    title: row.title,
    description: row.description,
    photo_urls: photos,
    completion_photo_urls: completionPhotos,
    status: row.status,
    reporter_id: includeReporterPii ? row.reporter_id : null,
    assigned_to: row.assigned_to,
    assigned_faculty_id: row.assigned_faculty_id ?? null,
    assigned_faculty_name: row.assigned_faculty_name ?? null,
    department_id: row.department_id ?? null,
    assigned_at: row.assigned_at ?? null,
    is_demo: Boolean(row.is_demo),
    idempotency_key: row.idempotency_key,
    created_at: row.created_at,
    updated_at: row.updated_at,
    resolved_at: row.resolved_at,
    verified_by: row.verified_by ?? null,
    verified_by_name: row.verifier_name ?? null,
    verified_at: row.verified_at ?? null,
    verification_note: row.verification_note ?? null,
    room: row.room_name
      ? {
          id: row.room_id,
          name: row.room_name,
          type: row.room_type ?? 'classroom',
          floor: row.room_floor ?? 'GF',
          building: row.room_building ?? 'Institute Building',
          wing: row.room_wing ?? '',
          width: Number(row.room_width ?? 0),
          depth: Number(row.room_depth ?? 0),
          needs_review: Boolean(row.room_needs_review),
          svgBounds: SVG_BOUNDS_BY_ROOM.get(row.room_id),
        }
      : null,
    technician: row.assigned_to && row.tech_name
      ? {
          id: row.assigned_to,
          name: row.tech_name,
          specialty: row.tech_specialty ?? 'electrical',
          phone: row.tech_phone ?? '',
          active: Boolean(row.tech_active ?? 1),
        }
      : null,
    reporter: includeReporterPii && row.reporter_id
      ? {
          full_name: row.reporter_name,
          email: row.reporter_email,
          enrollment_no: row.reporter_enrollment_no,
          institute_id: row.reporter_institute_id,
        }
      : null,
  };
}

export function listIssues(filters?: {
  status?: string;
  urgency?: string;
  category?: string;
  building?: string;
  search?: string;
  overdueOnly?: boolean;
  includeDemo?: boolean;
}): Issue[] {
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (filters?.status && filters.status !== 'all') {
    if (filters.status === 'pending') {
      clauses.push("i.status IN ('reported', 'acknowledged')");
    } else {
      clauses.push('i.status = ?');
      params.push(filters.status);
    }
  }
  if (filters?.urgency && filters.urgency !== 'all') {
    clauses.push('i.urgency = ?');
    params.push(filters.urgency);
  }
  if (filters?.category && filters.category !== 'all') {
    clauses.push('i.category = ?');
    params.push(filters.category);
  }
  if (filters?.includeDemo === false) {
    clauses.push('i.is_demo = 0');
  }
  if (filters?.building && filters.building !== 'all') {
    clauses.push('r.building = ?');
    params.push(filters.building);
  }
  if (filters?.overdueOnly) {
    const overdueCutoff = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    clauses.push("i.status != 'resolved' AND i.created_at <= ?");
    params.push(overdueCutoff);
  }
  if (filters?.search?.trim()) {
    const pattern = `%${filters.search.trim().toLowerCase()}%`;
    clauses.push(
      '(LOWER(i.ticket_id) LIKE ? OR LOWER(i.title) LIKE ? OR LOWER(i.room_id) LIKE ? OR LOWER(r.name) LIKE ? OR LOWER(COALESCE(t.name, \'\')) LIKE ?)',
    );
    params.push(pattern, pattern, pattern, pattern, pattern);
  }

  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const sql = `${ISSUE_JOIN_SELECT} ${whereSql} ORDER BY i.created_at DESC`;
  const rows = db.prepare(sql).all(...params) as unknown as JoinedIssueRow[];
  return rows.map((row) => mapJoinedIssue(row, true));
}

export function listPublicMapIssues(): MapIssueMarker[] {
  const rows = db
    .prepare(`
      SELECT
        i.id,
        i.ticket_id,
        i.room_id,
        COALESCE(r.building, 'Institute Building') AS building,
        i.category,
        i.urgency,
        i.status,
        i.title,
        i.created_at,
        i.updated_at,
        t.name AS technician_name
      FROM issues i
      LEFT JOIN rooms r ON r.id = i.room_id
      LEFT JOIN technicians t ON t.id = i.assigned_to
      ORDER BY i.created_at DESC
    `)
    .all() as unknown as MapIssueMarker[];
  return rows;
}

export function listMyIssues(userId: string): Issue[] {
  const rows = db
    .prepare(`${ISSUE_JOIN_SELECT} WHERE i.reporter_id = ? ORDER BY i.created_at DESC`)
    .all(userId) as unknown as JoinedIssueRow[];
  return rows.map((row) => mapJoinedIssue(row, true));
}

export function listWorkerIssues(technicianId: string): Issue[] {
  const rows = db
    .prepare(`${ISSUE_JOIN_SELECT} WHERE i.assigned_to = ? ORDER BY i.updated_at DESC`)
    .all(technicianId) as unknown as JoinedIssueRow[];
  return rows.map((row) => mapJoinedIssue(row, false));
}

export function getIssueById(issueId: string, includeReporterPii = true): Issue | null {
  const row = db
    .prepare(`${ISSUE_JOIN_SELECT} WHERE i.id = ?`)
    .get(issueId) as unknown as JoinedIssueRow | undefined;
  return row ? mapJoinedIssue(row, includeReporterPii) : null;
}

export function getMyIssueDetails(issueId: string, userId: string): TicketLookupResult | null {
  const row = db
    .prepare(`${ISSUE_JOIN_SELECT} WHERE i.id = ? AND i.reporter_id = ?`)
    .get(issueId, userId) as unknown as JoinedIssueRow | undefined;

  if (!row) return null;

  const issue = mapJoinedIssue(row, true);
  const events = db
    .prepare('SELECT id, issue_id, status, note, actor_id, created_at FROM issue_events WHERE issue_id = ? ORDER BY created_at ASC')
    .all(issue.id) as unknown as IssueEvent[];

  return {
    issue,
    room: issue.room ?? null,
    technician: issue.technician ?? null,
    events,
  };
}

export function lookupTicket(ticketId: string): TicketLookupResult | null {
  const normalized = ticketId.trim().toUpperCase();
  const row = db
    .prepare(`${ISSUE_JOIN_SELECT} WHERE UPPER(i.ticket_id) = ?`)
    .get(normalized) as unknown as JoinedIssueRow | undefined;

  if (!row) return null;

  const issue = mapJoinedIssue(row, false);
  const events = db
    .prepare('SELECT id, issue_id, status, note, actor_id, created_at FROM issue_events WHERE issue_id = ? ORDER BY created_at ASC')
    .all(issue.id) as unknown as IssueEvent[];

  return {
    issue,
    room: issue.room ?? null,
    technician: issue.technician ?? null,
    events,
  };
}

export function createIssueRecord(reporterId: string, input: CreateIssueInput): Issue {
  const lookup = getRoomStatusLookup(input.room_id);
  if (!lookup) {
    throw new Error('Selected room was not found in the campus directory.');
  }
  if (!lookup.isActive) {
    throw new Error('This location is currently inactive and cannot accept new reports.');
  }

  if (input.idempotency_key) {
    const existing = db
      .prepare('SELECT id FROM issues WHERE idempotency_key = ?')
      .get(input.idempotency_key) as { id: string } | undefined;
    if (existing) {
      const loaded = getIssueById(existing.id);
      if (loaded) return loaded;
    }
  }

  const oneHourAgo = new Date(Date.now() - 3600 * 1000).toISOString();
  const recentRow = db
    .prepare(
      'SELECT COUNT(*) AS count FROM issues WHERE reporter_id = ? AND is_demo = 0 AND created_at > ?',
    )
    .get(reporterId, oneHourAgo) as { count: number };

  if (recentRow.count >= 5) {
    throw new Error('Report limit reached: you can submit up to 5 issues per hour.');
  }

  const now = new Date().toISOString();
  const issueId = crypto.randomUUID();
  const photosJson = JSON.stringify(input.photo_urls ?? []);

  db.exec('BEGIN');
  try {
    const seqRow = db
      .prepare(
        "UPDATE counters SET value = value + 1 WHERE name = 'ticket_seq' RETURNING value",
      )
      .get() as { value: number } | undefined;

    const seq = seqRow?.value ?? 2048;
    const ticketId = `CC-${seq}`;

    db.prepare(`
      INSERT INTO issues (
        id, ticket_id, room_id, category, urgency, title, description,
        photo_urls, status, reporter_id, assigned_to, is_demo, idempotency_key,
        created_at, updated_at, resolved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'reported', ?, NULL, 0, ?, ?, ?, NULL)
    `).run(
      issueId,
      ticketId,
      input.room_id,
      input.category,
      input.urgency,
      input.title.trim(),
      input.description.trim(),
      photosJson,
      reporterId,
      input.idempotency_key,
      now,
      now,
    );

    db.prepare(`
      INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at)
      VALUES (?, ?, 'reported', 'Issue submitted via CampusCare', ?, ?)
    `).run(crypto.randomUUID(), issueId, reporterId, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const created = getIssueById(issueId);
  if (!created) {
    throw new Error('Failed to load created issue.');
  }
  return created;
}

export function updateIssueStatus(
  issueId: string,
  status: IssueStatus,
  actorId: string,
  note?: string,
): Issue {
  const existing = db.prepare('SELECT id, status FROM issues WHERE id = ?').get(issueId) as
    | { id: string; status: IssueStatus }
    | undefined;
  if (!existing) {
    throw new Error('Ticket not found.');
  }

  const now = new Date().toISOString();
  const isResolved = status === 'resolved';
  const resolvedAt = isResolved ? now : null;
  const verifiedBy = isResolved ? actorId : null;
  const verifiedAt = isResolved ? now : null;
  const eventNote =
    note?.trim() ||
    (isResolved
      ? 'Verified and marked resolved by Admin'
      : status === 'completed'
        ? 'Marked completed (awaiting Admin verification)'
        : `Status updated to ${status.replace('_', ' ')}`);
  const verificationNote = isResolved ? eventNote : null;

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE issues SET status = ?, updated_at = ?, resolved_at = ?, verified_by = ?, verified_at = ?, verification_note = ? WHERE id = ?',
    ).run(status, now, resolvedAt, verifiedBy, verifiedAt, verificationNote, issueId);

    db.prepare(
      'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(crypto.randomUUID(), issueId, status, eventNote, actorId, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = getIssueById(issueId);
  if (!updated) throw new Error('Failed to reload issue.');
  return updated;
}

export function workerUpdateIssueStatus(
  issueId: string,
  technicianId: string,
  actorUserId: string,
  status: 'in_progress' | 'completed',
  note?: string,
  completionPhotoUrls?: string[],
): Issue {
  const existing = db
    .prepare('SELECT id, status, assigned_to, completion_photo_urls FROM issues WHERE id = ?')
    .get(issueId) as
    | {
        id: string;
        status: IssueStatus;
        assigned_to: string | null;
        completion_photo_urls: string | null;
      }
    | undefined;

  if (!existing) {
    throw new Error('Ticket not found.');
  }
  if (existing.assigned_to !== technicianId) {
    throw new Error('Access denied: this complaint is not assigned to you.');
  }
  if (existing.status === 'resolved') {
    throw new Error('This complaint has already been verified and resolved by Admin.');
  }

  const existingCompletionPhotos = parsePhotoJson(existing.completion_photo_urls);
  const incomingCompletionPhotos = (completionPhotoUrls ?? []).filter((url) =>
    /^\/api\/uploads\/[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(url),
  );
  const mergedCompletionPhotos =
    incomingCompletionPhotos.length > 0
      ? Array.from(new Set([...existingCompletionPhotos, ...incomingCompletionPhotos])).slice(0, 3)
      : existingCompletionPhotos;

  const now = new Date().toISOString();
  const defaultNote =
    status === 'in_progress'
      ? 'Worker started repair (Work in Progress)'
      : 'Worker marked task Completed — awaiting Admin verification';
  const eventNote = note?.trim() ? `${defaultNote}: ${note.trim()}` : defaultNote;

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE issues SET status = ?, completion_photo_urls = ?, updated_at = ?, resolved_at = NULL, verified_by = NULL, verified_at = NULL, verification_note = NULL WHERE id = ?',
    ).run(status, JSON.stringify(mergedCompletionPhotos), now, issueId);

    db.prepare(
      'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(crypto.randomUUID(), issueId, status, eventNote, actorUserId, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = getIssueById(issueId, false);
  if (!updated) throw new Error('Failed to reload issue.');
  return updated;
}

export function verifyCompletedIssue(
  issueId: string,
  adminUserId: string,
  approved: boolean,
  note?: string,
): Issue {
  const existing = db.prepare('SELECT id, status FROM issues WHERE id = ?').get(issueId) as
    | { id: string; status: IssueStatus }
    | undefined;

  if (!existing) {
    throw new Error('Ticket not found.');
  }
  if (existing.status !== 'completed') {
    throw new Error('Only complaints marked Completed by a worker can be verified here.');
  }

  const nextStatus: IssueStatus = approved ? 'resolved' : 'in_progress';
  const now = new Date().toISOString();
  const resolvedAt = approved ? now : null;
  const verifiedBy = approved ? adminUserId : null;
  const verifiedAt = approved ? now : null;
  const verificationNote = approved
    ? note?.trim() || 'Work verified by Admin and officially marked Resolved'
    : null;
  const eventNote = approved
    ? note?.trim()
      ? `Verified by Admin: ${note.trim()}`
      : 'Work verified by Admin and officially marked Resolved'
    : note?.trim()
      ? `Verification rejected by Admin (returned to worker): ${note.trim()}`
      : 'Verification rejected by Admin — returned to worker for rework';

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE issues SET status = ?, updated_at = ?, resolved_at = ?, verified_by = ?, verified_at = ?, verification_note = ? WHERE id = ?',
    ).run(nextStatus, now, resolvedAt, verifiedBy, verifiedAt, verificationNote, issueId);

    db.prepare(
      'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(crypto.randomUUID(), issueId, nextStatus, eventNote, adminUserId, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = getIssueById(issueId);
  if (!updated) throw new Error('Failed to reload issue.');
  return updated;
}

export function assignIssueTechnician(
  issueId: string,
  technicianId: string | null,
  actorId: string,
): Issue {
  const current = db.prepare('SELECT id, status FROM issues WHERE id = ?').get(issueId) as
    | { id: string; status: IssueStatus }
    | undefined;
  if (!current) {
    throw new Error('Ticket not found.');
  }

  let techName: string | null = null;
  if (technicianId) {
    const tech = db
      .prepare('SELECT id, name FROM technicians WHERE id = ? AND active = 1')
      .get(technicianId) as { id: string; name: string } | undefined;
    if (!tech) {
      throw new Error('Selected worker was not found.');
    }
    techName = tech.name;
  }

  const nextStatus: IssueStatus =
    technicianId && (current.status === 'reported' || current.status === 'acknowledged')
      ? 'assigned'
      : current.status;
  const now = new Date().toISOString();
  const eventNote = techName ? `Assigned to worker ${techName}` : 'Worker unassigned';

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE issues SET assigned_to = ?, status = ?, updated_at = ? WHERE id = ?',
    ).run(technicianId, nextStatus, now, issueId);

    db.prepare(
      'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(crypto.randomUUID(), issueId, nextStatus, eventNote, actorId, now);

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const updated = getIssueById(issueId);
  if (!updated) throw new Error('Failed to reload issue.');
  return updated;
}

// ---------------------------------------------------------------------------
// Student Complaint Box & Escalation Queries
// ---------------------------------------------------------------------------

interface JoinedComplaintRow {
  id: string;
  complaint_code: string;
  ticket_id: string | null;
  issue_id: string | null;
  room_id: string | null;
  complaint_type: ComplaintType;
  subject: string;
  message: string;
  reporter_id: string | null;
  status: ComplaintStatus;
  admin_response: string | null;
  created_at: string;
  updated_at: string;
  reporter_name: string | null;
  reporter_email: string | null;
  reporter_enrollment_no: string | null;
  room_name: string | null;
  room_building: string | null;
  room_floor: Room['floor'] | null;
}

const COMPLAINT_JOIN_SELECT = `
  SELECT
    c.*,
    p.full_name AS reporter_name,
    p.email AS reporter_email,
    p.enrollment_no AS reporter_enrollment_no,
    r.name AS room_name,
    r.building AS room_building,
    r.floor AS room_floor
  FROM complaints c
  LEFT JOIN profiles p ON p.id = c.reporter_id
  LEFT JOIN rooms r ON r.id = c.room_id
`;

function mapJoinedComplaint(row: JoinedComplaintRow): StudentComplaint {
  return {
    id: row.id,
    complaint_code: row.complaint_code,
    ticket_id: row.ticket_id,
    issue_id: row.issue_id,
    room_id: row.room_id,
    complaint_type: row.complaint_type,
    subject: row.subject,
    message: row.message,
    reporter_id: row.reporter_id,
    status: row.status,
    admin_response: row.admin_response,
    created_at: row.created_at,
    updated_at: row.updated_at,
    reporter: row.reporter_id
      ? {
          full_name: row.reporter_name,
          email: row.reporter_email,
          enrollment_no: row.reporter_enrollment_no,
        }
      : null,
    room: row.room_id && row.room_name
      ? {
          id: row.room_id,
          name: row.room_name,
          building: row.room_building ?? 'Institute Building',
          floor: row.room_floor ?? 'GF',
        }
      : null,
  };
}

export function createComplaintRecord(
  reporterId: string,
  input: CreateComplaintInput,
): StudentComplaint {
  const normalizedTicket = input.ticket_id?.trim().toUpperCase() || null;
  let linkedIssueId: string | null = null;
  let linkedIssueOwnerId: string | null = null;
  let linkedIssueStatus: IssueStatus | null = null;
  let resolvedRoomId: string | null = input.room_id?.trim() || null;

  if (normalizedTicket) {
    const issueRow = db
      .prepare('SELECT id, room_id, reporter_id, status FROM issues WHERE UPPER(ticket_id) = ?')
      .get(normalizedTicket) as
      | { id: string; room_id: string; reporter_id: string | null; status: IssueStatus }
      | undefined;

    if (!issueRow) {
      throw new Error(`No ticket found matching ${normalizedTicket}.`);
    }
    linkedIssueId = issueRow.id;
    linkedIssueOwnerId = issueRow.reporter_id;
    linkedIssueStatus = issueRow.status;
    if (!resolvedRoomId) {
      resolvedRoomId = issueRow.room_id;
    }
  }

  if (resolvedRoomId) {
    const roomExists = db.prepare('SELECT id FROM rooms WHERE id = ?').get(resolvedRoomId) as
      | { id: string }
      | undefined;
    if (!roomExists) {
      resolvedRoomId = null;
    }
  }

  const now = new Date().toISOString();
  const complaintId = crypto.randomUUID();

  db.exec('BEGIN');
  try {
    const seqRow = db
      .prepare(
        "UPDATE counters SET value = value + 1 WHERE name = 'complaint_seq' RETURNING value",
      )
      .get() as { value: number } | undefined;

    const seq = seqRow?.value ?? 1001;
    const complaintCode = `CMP-${seq}`;

    db.prepare(`
      INSERT INTO complaints (
        id, complaint_code, ticket_id, issue_id, room_id, complaint_type,
        subject, message, reporter_id, status, admin_response, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', NULL, ?, ?)
    `).run(
      complaintId,
      complaintCode,
      normalizedTicket,
      linkedIssueId,
      resolvedRoomId,
      input.complaint_type,
      input.subject.trim(),
      input.message.trim(),
      reporterId,
      now,
      now,
    );

    // If the original ticket owner reports a False Completion on a completed/resolved ticket,
    // automatically reopen the ticket back to 'reported' so maintenance re-inspects it.
    if (
      linkedIssueId &&
      input.complaint_type === 'false_completion' &&
      linkedIssueOwnerId === reporterId &&
      (linkedIssueStatus === 'completed' || linkedIssueStatus === 'resolved')
    ) {
      db.prepare(
        "UPDATE issues SET status = 'reported', updated_at = ?, resolved_at = NULL, verified_by = NULL, verified_at = NULL, verification_note = NULL WHERE id = ?",
      ).run(now, linkedIssueId);

      db.prepare(
        'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(
        crypto.randomUUID(),
        linkedIssueId,
        'reported',
        `Reopened by student due to False Completion complaint (${complaintCode}): ${input.subject.trim()}`,
        reporterId,
        now,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db
    .prepare(`${COMPLAINT_JOIN_SELECT} WHERE c.id = ?`)
    .get(complaintId) as unknown as JoinedComplaintRow | undefined;

  if (!row) {
    throw new Error('Failed to load created complaint.');
  }
  return mapJoinedComplaint(row);
}

export function listMyComplaints(reporterId: string): StudentComplaint[] {
  const rows = db
    .prepare(`${COMPLAINT_JOIN_SELECT} WHERE c.reporter_id = ? ORDER BY c.created_at DESC`)
    .all(reporterId) as unknown as JoinedComplaintRow[];
  return rows.map(mapJoinedComplaint);
}

export function listAllComplaints(): StudentComplaint[] {
  const rows = db
    .prepare(`${COMPLAINT_JOIN_SELECT} ORDER BY c.created_at DESC`)
    .all() as unknown as JoinedComplaintRow[];
  return rows.map(mapJoinedComplaint);
}

export function updateComplaintAdmin(
  complaintId: string,
  adminUserId: string,
  input: {
    status: ComplaintStatus;
    admin_response?: string;
    reopen_ticket?: boolean;
  },
): StudentComplaint {
  const existing = db
    .prepare('SELECT id, complaint_code, issue_id, subject FROM complaints WHERE id = ?')
    .get(complaintId) as
    | { id: string; complaint_code: string; issue_id: string | null; subject: string }
    | undefined;

  if (!existing) {
    throw new Error('Complaint record not found.');
  }

  const now = new Date().toISOString();

  db.exec('BEGIN');
  try {
    db.prepare(
      'UPDATE complaints SET status = ?, admin_response = COALESCE(?, admin_response), updated_at = ? WHERE id = ?',
    ).run(input.status, input.admin_response?.trim() || null, now, complaintId);

    if (input.reopen_ticket && existing.issue_id) {
      db.prepare(
        "UPDATE issues SET status = 'reported', updated_at = ?, resolved_at = NULL, verified_by = NULL, verified_at = NULL, verification_note = NULL WHERE id = ?",
      ).run(now, existing.issue_id);

      db.prepare(
        'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      ).run(
        crypto.randomUUID(),
        existing.issue_id,
        'reported',
        `Ticket reopened by Admin following ${existing.complaint_code} (${existing.subject})`,
        adminUserId,
        now,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const row = db
    .prepare(`${COMPLAINT_JOIN_SELECT} WHERE c.id = ?`)
    .get(complaintId) as unknown as JoinedComplaintRow | undefined;

  if (!row) {
    throw new Error('Failed to reload complaint.');
  }
  return mapJoinedComplaint(row);
}

// ---------------------------------------------------------------------------
// Real Aggregated Campus Analytics
// ---------------------------------------------------------------------------

export function computeCampusStats(): CampusStats {
  const totalRow = db.prepare('SELECT COUNT(*) AS count FROM issues').get() as { count: number };
  const pendingOpenRow = db
    .prepare("SELECT COUNT(*) AS count FROM issues WHERE status IN ('reported', 'acknowledged')")
    .get() as { count: number };
  const assignedRow = db
    .prepare("SELECT COUNT(*) AS count FROM issues WHERE status = 'assigned'")
    .get() as { count: number };
  const inProgressRow = db
    .prepare("SELECT COUNT(*) AS count FROM issues WHERE status = 'in_progress'")
    .get() as { count: number };
  const openRow = db
    .prepare("SELECT COUNT(*) AS count FROM issues WHERE status != 'resolved'")
    .get() as { count: number };
  const urgentOpenRow = db
    .prepare(
      "SELECT COUNT(*) AS count FROM issues WHERE status != 'resolved' AND urgency = 'urgent'",
    )
    .get() as { count: number };
  const pendingVerificationRow = db
    .prepare("SELECT COUNT(*) AS count FROM issues WHERE status = 'completed'")
    .get() as { count: number };
  const resolvedTotalRow = db
    .prepare("SELECT COUNT(*) AS count FROM issues WHERE status = 'resolved'")
    .get() as { count: number };
  const overdueCutoff = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
  const overdueRow = db
    .prepare("SELECT COUNT(*) AS count FROM issues WHERE status != 'resolved' AND created_at <= ?")
    .get(overdueCutoff) as { count: number };
  const openEscalationsRow = db
    .prepare("SELECT COUNT(*) AS count FROM complaints WHERE status != 'resolved'")
    .get() as { count: number };

  const weekAgoIso = new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
  const resolvedWeekRow = db
    .prepare(
      "SELECT COUNT(*) AS count FROM issues WHERE status = 'resolved' AND resolved_at >= ?",
    )
    .get(weekAgoIso) as { count: number };

  const avgRow = db
    .prepare(`
      SELECT AVG((julianday(resolved_at) - julianday(created_at)) * 24.0) AS avg_hours
      FROM issues
      WHERE status = 'resolved' AND resolved_at IS NOT NULL
    `)
    .get() as { avg_hours: number | null };

  const roomCounts = db
    .prepare(`
      SELECT
        room_id,
        SUM(CASE WHEN status != 'resolved' THEN 1 ELSE 0 END) AS open_count,
        SUM(CASE WHEN status != 'resolved' AND urgency = 'urgent' THEN 1 ELSE 0 END) AS urgent_count,
        COUNT(*) AS total_count
      FROM issues
      GROUP BY room_id
    `)
    .all() as unknown as RoomIssueSummary[];

  const byBuilding = db
    .prepare(`
      SELECT
        r.building AS building,
        SUM(CASE WHEN i.status != 'resolved' THEN 1 ELSE 0 END) AS open,
        SUM(CASE WHEN i.status = 'resolved' THEN 1 ELSE 0 END) AS resolved,
        COUNT(*) AS total
      FROM issues i
      JOIN rooms r ON r.id = i.room_id
      GROUP BY r.building
      ORDER BY total DESC
    `)
    .all() as unknown as CampusStats['by_building'];

  const byCategory = db
    .prepare(`
      SELECT category, COUNT(*) AS count
      FROM issues
      GROUP BY category
      ORDER BY count DESC
    `)
    .all() as unknown as CampusStats['by_category'];

  const topProblemRooms = db
    .prepare(`
      SELECT
        r.id AS room_id,
        r.name AS name,
        r.building AS building,
        r.floor AS floor,
        SUM(CASE WHEN i.status != 'resolved' THEN 1 ELSE 0 END) AS open_count,
        SUM(CASE WHEN i.status != 'resolved' AND i.urgency = 'urgent' THEN 1 ELSE 0 END) AS urgent_count
      FROM issues i
      JOIN rooms r ON r.id = i.room_id
      GROUP BY r.id
      HAVING open_count > 0
      ORDER BY open_count DESC, urgent_count DESC
      LIMIT 5
    `)
    .all() as unknown as CampusStats['top_problem_rooms'];

  const dailyTrend: CampusStats['daily_trend'] = [];
  const allIssuesDates = db
    .prepare('SELECT created_at, resolved_at FROM issues')
    .all() as Array<{ created_at: string; resolved_at: string | null }>;

  const reportedByDay = new Map<string, number>();
  const resolvedByDay = new Map<string, number>();

  for (const row of allIssuesDates) {
    const cDay = row.created_at.slice(0, 10);
    reportedByDay.set(cDay, (reportedByDay.get(cDay) ?? 0) + 1);
    if (row.resolved_at) {
      const rDay = row.resolved_at.slice(0, 10);
      resolvedByDay.set(rDay, (resolvedByDay.get(rDay) ?? 0) + 1);
    }
  }

  for (let d = 13; d >= 0; d--) {
    const dt = new Date(Date.now() - d * 24 * 3600 * 1000);
    const key = dt.toISOString().slice(0, 10);
    dailyTrend.push({
      date: key.slice(5),
      reported: reportedByDay.get(key) ?? 0,
      resolved: resolvedByDay.get(key) ?? 0,
    });
  }

  return {
    total_reported: totalRow.count,
    open_count: openRow.count,
    pending_count: pendingOpenRow.count,
    assigned_count: assignedRow.count,
    in_progress_count: inProgressRow.count,
    urgent_open_count: urgentOpenRow.count,
    pending_verification_count: pendingVerificationRow.count,
    resolved_total_count: resolvedTotalRow.count,
    overdue_count: overdueRow.count,
    open_escalations_count: openEscalationsRow.count,
    resolved_this_week: resolvedWeekRow.count,
    avg_fix_hours: avgRow.avg_hours !== null ? Math.round(avgRow.avg_hours * 10) / 10 : null,
    room_counts: roomCounts,
    by_building: byBuilding,
    by_category: byCategory,
    daily_trend: dailyTrend,
    top_problem_rooms: topProblemRooms,
  };
}

// ---------------------------------------------------------------------------
// Departments
// ---------------------------------------------------------------------------

export function listDepartments(): Department[] {
  const rows = db
    .prepare('SELECT id, code, name, building, active FROM departments WHERE active = 1 ORDER BY name ASC')
    .all() as Array<{
    id: string;
    code: string;
    name: string;
    building: string | null;
    active: number;
  }>;
  return rows.map((r) => ({ ...r, active: Boolean(r.active) }));
}

// ---------------------------------------------------------------------------
// Audit Logging
// ---------------------------------------------------------------------------

export function recordAuditLog(params: {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  targetType?: string | null;
  targetId?: string | null;
  details?: Record<string, unknown> | null;
  ipAddress?: string | null;
}): void {
  try {
    db.prepare(`
      INSERT INTO audit_logs (
        id, actor_id, actor_role, action, target_type, target_id, details_json, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      params.actorId ?? null,
      params.actorRole ?? null,
      params.action,
      params.targetType ?? null,
      params.targetId ?? null,
      params.details ? JSON.stringify(params.details) : null,
      params.ipAddress ?? null,
      new Date().toISOString(),
    );
  } catch (err) {
    console.error('[audit] failed to record audit log:', err);
  }
}

export function listAuditLogs(limit = 120): AuditLogEntry[] {
  const safeLimit = Math.min(Math.max(1, limit), 500);
  return db
    .prepare(`
      SELECT
        a.*,
        p.full_name AS actor_name,
        u.email AS actor_email
      FROM audit_logs a
      LEFT JOIN profiles p ON p.id = a.actor_id
      LEFT JOIN users u ON u.id = a.actor_id
      ORDER BY a.created_at DESC
      LIMIT ?
    `)
    .all(safeLimit) as unknown as AuditLogEntry[];
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export function createNotification(params: {
  userId: string;
  title: string;
  message: string;
  type?: NotificationType;
  link?: string | null;
}): void {
  try {
    db.prepare(`
      INSERT INTO notifications (id, user_id, title, message, type, link, read_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?)
    `).run(
      crypto.randomUUID(),
      params.userId,
      params.title.trim(),
      params.message.trim(),
      params.type ?? 'info',
      params.link ?? null,
      new Date().toISOString(),
    );
  } catch (err) {
    console.error('[notifications] insert failed:', err);
  }
}

export function notifyAdmins(params: {
  title: string;
  message: string;
  type?: NotificationType;
  link?: string | null;
}): void {
  const admins = db
    .prepare("SELECT DISTINCT user_id FROM user_roles WHERE role = 'admin'")
    .all() as Array<{ user_id: string }>;
  for (const admin of admins) {
    createNotification({ userId: admin.user_id, ...params });
  }
}

export function listUserNotifications(userId: string, limit = 40): NotificationItem[] {
  return db
    .prepare(`
      SELECT id, user_id, title, message, type, link, read_at, created_at
      FROM notifications
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `)
    .all(userId, Math.min(Math.max(1, limit), 100)) as unknown as NotificationItem[];
}

export function markNotificationRead(notificationId: string, userId: string): boolean {
  const res = db
    .prepare('UPDATE notifications SET read_at = ? WHERE id = ? AND user_id = ? AND read_at IS NULL')
    .run(new Date().toISOString(), notificationId, userId);
  return Number(res.changes ?? 0) > 0;
}

export function markAllNotificationsRead(userId: string): number {
  const res = db
    .prepare('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL')
    .run(new Date().toISOString(), userId);
  return Number(res.changes ?? 0);
}

// ---------------------------------------------------------------------------
// Announcements
// ---------------------------------------------------------------------------

export function listAnnouncementsForRoles(roles: AppRole[]): Announcement[] {
  const isAdmin = roles.includes('admin');
  const nowIso = new Date().toISOString();

  let whereClause = '(a.expires_at IS NULL OR a.expires_at > ?)';
  const params: string[] = [nowIso];

  if (!isAdmin) {
    const allowed: string[] = ["'all'"];
    if (roles.includes('student')) allowed.push("'students'");
    if (roles.includes('faculty')) allowed.push("'faculty'");
    if (roles.includes('worker')) allowed.push("'staff'");
    whereClause += ` AND a.audience IN (${allowed.join(', ')})`;
  }

  const rows = db
    .prepare(`
      SELECT
        a.*,
        d.name AS department_name,
        p.full_name AS author_name
      FROM announcements a
      LEFT JOIN departments d ON d.id = a.department_id
      LEFT JOIN profiles p ON p.id = a.author_id
      WHERE ${whereClause}
      ORDER BY a.pinned DESC, a.published_at DESC
      LIMIT 60
    `)
    .all(...params) as Array<Omit<Announcement, 'pinned'> & { pinned: number }>;

  return rows.map((r) => ({ ...r, pinned: Boolean(r.pinned) }));
}

export function createAnnouncement(
  authorId: string,
  input: {
    title: string;
    body: string;
    category: AnnouncementCategory;
    audience: AnnouncementAudience;
    pinned?: boolean;
    department_id?: string | null;
    expires_at?: string | null;
  },
): Announcement {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO announcements (
      id, title, body, category, audience, pinned, department_id, author_id, published_at, expires_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.title.trim(),
    input.body.trim(),
    input.category,
    input.audience,
    input.pinned ? 1 : 0,
    input.department_id?.trim() || null,
    authorId,
    now,
    input.expires_at?.trim() || null,
    now,
    now,
  );

  const row = db
    .prepare(`
      SELECT a.*, d.name AS department_name, p.full_name AS author_name
      FROM announcements a
      LEFT JOIN departments d ON d.id = a.department_id
      LEFT JOIN profiles p ON p.id = a.author_id
      WHERE a.id = ?
    `)
    .get(id) as (Omit<Announcement, 'pinned'> & { pinned: number }) | undefined;

  if (!row) throw new Error('Failed to load created announcement.');
  return { ...row, pinned: Boolean(row.pinned) };
}

export function updateAnnouncement(
  id: string,
  input: {
    title?: string;
    body?: string;
    category?: AnnouncementCategory;
    audience?: AnnouncementAudience;
    pinned?: boolean;
    department_id?: string | null;
    expires_at?: string | null;
  },
): Announcement {
  const existing = db.prepare('SELECT id FROM announcements WHERE id = ?').get(id) as
    | { id: string }
    | undefined;
  if (!existing) throw new Error('Announcement not found.');

  const now = new Date().toISOString();
  db.prepare(`
    UPDATE announcements SET
      title = COALESCE(?, title),
      body = COALESCE(?, body),
      category = COALESCE(?, category),
      audience = COALESCE(?, audience),
      pinned = COALESCE(?, pinned),
      department_id = CASE WHEN ? THEN ? ELSE department_id END,
      expires_at = CASE WHEN ? THEN ? ELSE expires_at END,
      updated_at = ?
    WHERE id = ?
  `).run(
    input.title?.trim() ?? null,
    input.body?.trim() ?? null,
    input.category ?? null,
    input.audience ?? null,
    input.pinned === undefined ? null : input.pinned ? 1 : 0,
    input.department_id !== undefined ? 1 : 0,
    input.department_id?.trim() || null,
    input.expires_at !== undefined ? 1 : 0,
    input.expires_at?.trim() || null,
    now,
    id,
  );

  const row = db
    .prepare(`
      SELECT a.*, d.name AS department_name, p.full_name AS author_name
      FROM announcements a
      LEFT JOIN departments d ON d.id = a.department_id
      LEFT JOIN profiles p ON p.id = a.author_id
      WHERE a.id = ?
    `)
    .get(id) as (Omit<Announcement, 'pinned'> & { pinned: number }) | undefined;
  if (!row) throw new Error('Failed to reload announcement.');
  return { ...row, pinned: Boolean(row.pinned) };
}

export function deleteAnnouncement(id: string): boolean {
  const res = db.prepare('DELETE FROM announcements WHERE id = ?').run(id);
  return Number(res.changes ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Platform Settings (non-secret)
// ---------------------------------------------------------------------------

export function getPlatformSettings(): PlatformSettings {
  const rows = db.prepare('SELECT key, value FROM platform_settings').all() as Array<{
    key: string;
    value: string;
  }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const slaParsed = Number(map.get('maintenance_sla_hours') ?? '48');

  return {
    require_registration_approval: (map.get('require_registration_approval') ?? 'true') === 'true',
    maintenance_sla_hours: Number.isFinite(slaParsed) && slaParsed >= 4 ? slaParsed : 48,
    support_email: map.get('support_email') ?? '',
    campus_notice_banner: map.get('campus_notice_banner') ?? '',
    allow_public_demo: (map.get('allow_public_demo') ?? 'true') === 'true',
  };
}

export function updatePlatformSettings(patch: Partial<PlatformSettings>): PlatformSettings {
  const now = new Date().toISOString();
  const upsert = db.prepare(`
    INSERT INTO platform_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `);

  db.exec('BEGIN');
  try {
    if (patch.require_registration_approval !== undefined) {
      upsert.run('require_registration_approval', String(Boolean(patch.require_registration_approval)), now);
    }
    if (patch.maintenance_sla_hours !== undefined) {
      upsert.run('maintenance_sla_hours', String(Math.round(patch.maintenance_sla_hours)), now);
    }
    if (patch.support_email !== undefined) {
      upsert.run('support_email', patch.support_email.trim(), now);
    }
    if (patch.campus_notice_banner !== undefined) {
      upsert.run('campus_notice_banner', patch.campus_notice_banner.trim(), now);
    }
    if (patch.allow_public_demo !== undefined) {
      upsert.run('allow_public_demo', String(Boolean(patch.allow_public_demo)), now);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getPlatformSettings();
}

// ---------------------------------------------------------------------------
// Institute ID Auth, Lockout, Google Identities & Account Linking
// ---------------------------------------------------------------------------

const MAX_FAILED_LOGINS = 6;
const LOCKOUT_MINUTES = 15;

export function verifyUserByInstituteOrEmail(
  identifier: string,
  password: string,
  mode: 'institute_id' | 'email',
): { identity: SessionIdentity | null; lockedUntil: string | null } {
  const normalized =
    mode === 'institute_id' ? identifier.trim().toUpperCase() : identifier.trim().toLowerCase();

  const row = (
    mode === 'institute_id'
      ? db
          .prepare(
            'SELECT id, password_hash, failed_login_count, locked_until FROM users WHERE UPPER(institute_id) = ?',
          )
          .get(normalized)
      : db
          .prepare(
            'SELECT id, password_hash, failed_login_count, locked_until FROM users WHERE LOWER(email) = ?',
          )
          .get(normalized)
  ) as
    | {
        id: string;
        password_hash: string;
        failed_login_count: number;
        locked_until: string | null;
      }
    | undefined;

  if (!row) {
    return { identity: null, lockedUntil: null };
  }

  if (row.locked_until && new Date(row.locked_until).getTime() > Date.now()) {
    return { identity: null, lockedUntil: row.locked_until };
  }

  if (!verifyPassword(password, row.password_hash)) {
    const nextCount = (row.failed_login_count ?? 0) + 1;
    const lockedUntil =
      nextCount >= MAX_FAILED_LOGINS
        ? new Date(Date.now() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
        : null;
    db.prepare('UPDATE users SET failed_login_count = ?, locked_until = ? WHERE id = ?').run(
      nextCount >= MAX_FAILED_LOGINS ? 0 : nextCount,
      lockedUntil,
      row.id,
    );
    return { identity: null, lockedUntil };
  }

  if (row.failed_login_count > 0 || row.locked_until) {
    db.prepare('UPDATE users SET failed_login_count = 0, locked_until = NULL WHERE id = ?').run(
      row.id,
    );
  }

  return { identity: getUserIdentityById(row.id), lockedUntil: null };
}

export function logPasswordResetRequest(identifier: string): void {
  const trimmed = identifier.trim();
  if (!trimmed) return;
  const user = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ? OR UPPER(institute_id) = ? LIMIT 1')
    .get(trimmed.toLowerCase(), trimmed.toUpperCase()) as { id: string } | undefined;

  db.prepare(`
    INSERT INTO password_reset_requests (id, user_id, identifier, status, created_at)
    VALUES (?, ?, ?, 'logged', ?)
  `).run(crypto.randomUUID(), user?.id ?? null, trimmed.slice(0, 120), new Date().toISOString());
}

export function findOrCreateGoogleUser(params: {
  sub: string;
  email: string;
  emailVerified: boolean;
  hostedDomain: string | null;
  name: string | null;
}): { identity: SessionIdentity; isNew: boolean } {
  const normalizedEmail = params.email.trim().toLowerCase();

  // 1. Existing linked Google identity (canonical lookup)
  const linked = db
    .prepare("SELECT user_id FROM auth_identities WHERE provider = 'google' AND provider_subject = ?")
    .get(params.sub) as { user_id: string } | undefined;

  if (linked) {
    const identity = getUserIdentityById(linked.user_id);
    if (identity) return { identity, isNew: false };
  }

  // 2. Do NOT silently merge into an existing local password account without ownership proof!
  const existingEmail = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
    .get(normalizedEmail) as { id: string } | undefined;

  if (existingEmail) {
    throw new Error(
      'An institutional account with this email already exists. Please sign in with your Institute ID and password first, then link your Google account from Profile Settings.',
    );
  }

  // 3. Create new Google-authenticated account in pending_approval status until verified by Admin
  const userId = crypto.randomUUID();
  const now = new Date().toISOString();
  const googlePlaceholderHash = `google_only:${crypto.randomBytes(24).toString('hex')}`;
  const displayName = params.name?.trim() || normalizedEmail.split('@')[0] || 'Campus User';

  const settings = getPlatformSettings();
  const initialStatus: AccountStatus = settings.require_registration_approval
    ? 'pending_approval'
    : 'active';

  db.exec('BEGIN');
  try {
    db.prepare(`
      INSERT INTO users (id, email, password_hash, institute_id, account_status, created_at)
      VALUES (?, ?, ?, NULL, ?, ?)
    `).run(userId, normalizedEmail, googlePlaceholderHash, initialStatus, now);

    db.prepare(`
      INSERT INTO profiles (id, full_name, email, enrollment_no, institute_id, phone, created_at, updated_at)
      VALUES (?, ?, ?, NULL, NULL, NULL, ?, ?)
    `).run(userId, displayName, normalizedEmail, now, now);

    db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, 'student')").run(userId);

    db.prepare(`
      INSERT INTO auth_identities (id, user_id, provider, provider_subject, email, email_verified, hosted_domain, linked_at)
      VALUES (?, ?, 'google', ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      userId,
      params.sub,
      normalizedEmail,
      params.emailVerified ? 1 : 0,
      params.hostedDomain,
      now,
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const identity = getUserIdentityById(userId);
  if (!identity) throw new Error('Unable to create Google account profile.');
  return { identity, isNew: true };
}

export function linkGoogleIdentityToUser(params: {
  userId: string;
  sub: string;
  email: string;
  emailVerified: boolean;
  hostedDomain: string | null;
}): SessionIdentity {
  const existing = db
    .prepare("SELECT user_id FROM auth_identities WHERE provider = 'google' AND provider_subject = ?")
    .get(params.sub) as { user_id: string } | undefined;

  if (existing && existing.user_id !== params.userId) {
    throw new Error('This Google account is already linked to another CampusCare profile.');
  }
  if (!existing) {
    db.prepare(`
      INSERT INTO auth_identities (id, user_id, provider, provider_subject, email, email_verified, hosted_domain, linked_at)
      VALUES (?, ?, 'google', ?, ?, ?, ?, ?)
    `).run(
      crypto.randomUUID(),
      params.userId,
      params.sub,
      params.email.trim().toLowerCase(),
      params.emailVerified ? 1 : 0,
      params.hostedDomain,
      new Date().toISOString(),
    );
  }

  const identity = getUserIdentityById(params.userId);
  if (!identity) throw new Error('User profile not found.');
  return identity;
}

export function linkInstituteCredentialsToUser(params: {
  userId: string;
  instituteId: string;
  password: string;
}): SessionIdentity {
  const normalizedId = params.instituteId.trim().toUpperCase();
  const conflict = db
    .prepare('SELECT id FROM users WHERE UPPER(institute_id) = ? AND id != ?')
    .get(normalizedId, params.userId) as { id: string } | undefined;

  if (conflict) {
    throw new Error('This Institute ID is already linked to another account.');
  }

  const user = db.prepare('SELECT email FROM users WHERE id = ?').get(params.userId) as
    | { email: string }
    | undefined;
  if (!user) throw new Error('Account not found.');

  const now = new Date().toISOString();
  const hash = hashPassword(params.password);

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE users SET institute_id = ?, password_hash = ? WHERE id = ?').run(
      normalizedId,
      hash,
      params.userId,
    );
    db.prepare(
      'UPDATE profiles SET institute_id = ?, enrollment_no = COALESCE(enrollment_no, ?), updated_at = ? WHERE id = ?',
    ).run(normalizedId, normalizedId, now, params.userId);
    db.prepare(`
      INSERT INTO auth_identities (id, user_id, provider, provider_subject, email, email_verified, hosted_domain, linked_at)
      VALUES (?, ?, 'local', ?, ?, 1, NULL, ?)
      ON CONFLICT(provider, provider_subject) DO UPDATE SET linked_at = excluded.linked_at
    `).run(crypto.randomUUID(), params.userId, normalizedId, user.email, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const identity = getUserIdentityById(params.userId);
  if (!identity) throw new Error('Unable to reload updated account.');
  return identity;
}

export function updateOwnProfile(
  userId: string,
  input: {
    full_name: string;
    phone?: string | null;
    department_id?: string | null;
    designation?: string | null;
  },
): SessionIdentity {
  const now = new Date().toISOString();
  db.prepare(`
    UPDATE profiles
    SET full_name = ?, phone = ?, department_id = ?, designation = ?, updated_at = ?
    WHERE id = ?
  `).run(
    input.full_name.trim(),
    input.phone?.trim() || null,
    input.department_id?.trim() || null,
    input.designation?.trim() || null,
    now,
    userId,
  );
  const identity = getUserIdentityById(userId);
  if (!identity) throw new Error('Profile not found.');
  return identity;
}

// ---------------------------------------------------------------------------
// Student Registration Request & Approval Workflow
// ---------------------------------------------------------------------------

export function submitRegistrationRequest(params: {
  existingUserId?: string | null;
  full_name: string;
  institute_id: string;
  email: string;
  department_id: string;
  password?: string;
}): { request: RegistrationRequest; userId: string } {
  const normalizedEmail = params.email.trim().toLowerCase();
  const normalizedId = params.institute_id.trim().toUpperCase();

  const dept = db
    .prepare('SELECT id FROM departments WHERE id = ? AND active = 1')
    .get(params.department_id) as { id: string } | undefined;
  if (!dept) {
    throw new Error('Selected department was not found.');
  }

  const dupPending = db
    .prepare(
      "SELECT id FROM registration_requests WHERE status = 'PENDING_APPROVAL' AND (LOWER(email) = ? OR UPPER(institute_id) = ?)",
    )
    .get(normalizedEmail, normalizedId) as { id: string } | undefined;
  if (dupPending) {
    throw new Error('A pending registration request already exists for this email or Institute ID.');
  }

  const dupUser = params.existingUserId
    ? (db
        .prepare('SELECT id FROM users WHERE UPPER(institute_id) = ? AND id != ?')
        .get(normalizedId, params.existingUserId) as { id: string } | undefined)
    : (db
        .prepare('SELECT id FROM users WHERE LOWER(email) = ? OR UPPER(institute_id) = ?')
        .get(normalizedEmail, normalizedId) as { id: string } | undefined);

  if (dupUser) {
    throw new Error('An account with this email or Institute ID is already registered.');
  }

  const now = new Date().toISOString();
  const requestId = crypto.randomUUID();
  let userId = params.existingUserId ?? null;

  db.exec('BEGIN');
  try {
    if (!userId) {
      if (!params.password || params.password.length < 8) {
        throw new Error('A password of at least 8 characters is required to create your request.');
      }
      userId = crypto.randomUUID();
      const passwordHash = hashPassword(params.password);
      db.prepare(`
        INSERT INTO users (id, email, password_hash, institute_id, account_status, created_at)
        VALUES (?, ?, ?, ?, 'pending_approval', ?)
      `).run(userId, normalizedEmail, passwordHash, normalizedId, now);

      db.prepare(`
        INSERT INTO profiles (id, full_name, email, enrollment_no, institute_id, department_id, designation, phone, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'Student', NULL, ?, ?)
      `).run(userId, params.full_name.trim(), normalizedEmail, normalizedId, normalizedId, dept.id, now, now);

      db.prepare("INSERT INTO user_roles (user_id, role) VALUES (?, 'student')").run(userId);

      db.prepare(`
        INSERT INTO auth_identities (id, user_id, provider, provider_subject, email, email_verified, hosted_domain, linked_at)
        VALUES (?, ?, 'local', ?, ?, 0, NULL, ?)
      `).run(crypto.randomUUID(), userId, normalizedId, normalizedEmail, now);
    } else {
      db.prepare("UPDATE users SET institute_id = ?, account_status = 'pending_approval' WHERE id = ?").run(
        normalizedId,
        userId,
      );
      db.prepare(
        'UPDATE profiles SET full_name = ?, institute_id = ?, enrollment_no = ?, department_id = ?, updated_at = ? WHERE id = ?',
      ).run(params.full_name.trim(), normalizedId, normalizedId, dept.id, now, userId);
    }

    const googleSubRow = db
      .prepare("SELECT provider_subject, hosted_domain FROM auth_identities WHERE user_id = ? AND provider = 'google' LIMIT 1")
      .get(userId) as { provider_subject: string; hosted_domain: string | null } | undefined;

    db.prepare(`
      INSERT INTO registration_requests (
        id, user_id, google_sub, email, hosted_domain, institute_id, full_name, department_id, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING_APPROVAL', ?, ?)
    `).run(
      requestId,
      userId,
      googleSubRow?.provider_subject ?? null,
      normalizedEmail,
      googleSubRow?.hosted_domain ?? null,
      normalizedId,
      params.full_name.trim(),
      dept.id,
      now,
      now,
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  notifyAdmins({
    title: 'New registration approval request',
    message: `${params.full_name.trim()} (${normalizedId}) requested CampusCare access.`,
    type: 'registration',
    link: '/admin/registrations',
  });

  const row = db
    .prepare(`
      SELECT rr.*, d.name AS department_name, rp.full_name AS reviewed_by_name
      FROM registration_requests rr
      LEFT JOIN departments d ON d.id = rr.department_id
      LEFT JOIN profiles rp ON rp.id = rr.reviewed_by
      WHERE rr.id = ?
    `)
    .get(requestId) as unknown as RegistrationRequest;

  return { request: row, userId };
}

export function listRegistrationRequests(status?: RegistrationStatus | 'all'): RegistrationRequest[] {
  const hasFilter = status && status !== 'all';
  const rows = (
    hasFilter
      ? db
          .prepare(`
            SELECT rr.*, d.name AS department_name, rp.full_name AS reviewed_by_name
            FROM registration_requests rr
            LEFT JOIN departments d ON d.id = rr.department_id
            LEFT JOIN profiles rp ON rp.id = rr.reviewed_by
            WHERE rr.status = ?
            ORDER BY rr.created_at DESC
          `)
          .all(status)
      : db
          .prepare(`
            SELECT rr.*, d.name AS department_name, rp.full_name AS reviewed_by_name
            FROM registration_requests rr
            LEFT JOIN departments d ON d.id = rr.department_id
            LEFT JOIN profiles rp ON rp.id = rr.reviewed_by
            ORDER BY CASE rr.status WHEN 'PENDING_APPROVAL' THEN 0 ELSE 1 END, rr.created_at DESC
          `)
          .all()
  ) as unknown as RegistrationRequest[];
  return rows;
}

export function reviewRegistrationRequest(params: {
  requestId: string;
  adminUserId: string;
  decision: 'APPROVED' | 'REJECTED';
  adminNote?: string;
  grantRole?: 'student' | 'faculty';
}): RegistrationRequest {
  const existing = db
    .prepare('SELECT * FROM registration_requests WHERE id = ?')
    .get(params.requestId) as RegistrationRequest | undefined;

  if (!existing) throw new Error('Registration request not found.');
  if (existing.status !== 'PENDING_APPROVAL') {
    throw new Error(`This request has already been ${existing.status.toLowerCase()}.`);
  }

  const now = new Date().toISOString();
  const nextAccountStatus: AccountStatus =
    params.decision === 'APPROVED' ? 'active' : 'rejected';
  const grantRole = params.grantRole === 'faculty' ? 'faculty' : 'student';

  db.exec('BEGIN');
  try {
    db.prepare(`
      UPDATE registration_requests
      SET status = ?, admin_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      params.decision,
      params.adminNote?.trim() || null,
      params.adminUserId,
      now,
      now,
      params.requestId,
    );

    if (existing.user_id) {
      db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run(
        nextAccountStatus,
        existing.user_id,
      );
      if (params.decision === 'APPROVED') {
        db.prepare(
          'INSERT INTO user_roles (user_id, role) VALUES (?, ?) ON CONFLICT DO NOTHING',
        ).run(existing.user_id, grantRole);
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (existing.user_id) {
    createNotification({
      userId: existing.user_id,
      title:
        params.decision === 'APPROVED'
          ? 'Your CampusCare account is approved'
          : 'Registration request update',
      message:
        params.decision === 'APPROVED'
          ? `Welcome to CampusCare! Your Institute ID (${existing.institute_id}) has been verified for ${grantRole} access.`
          : params.adminNote?.trim() ||
            'Your registration request was not approved. Contact campus administration if you believe this is an error.',
      type: params.decision === 'APPROVED' ? 'success' : 'warning',
      link: params.decision === 'APPROVED' ? (grantRole === 'faculty' ? '/faculty' : '/student') : '/pending-approval',
    });
  }

  const updated = db
    .prepare(`
      SELECT rr.*, d.name AS department_name, rp.full_name AS reviewed_by_name
      FROM registration_requests rr
      LEFT JOIN departments d ON d.id = rr.department_id
      LEFT JOIN profiles rp ON rp.id = rr.reviewed_by
      WHERE rr.id = ?
    `)
    .get(params.requestId) as unknown as RegistrationRequest;

  return updated;
}

// ---------------------------------------------------------------------------
// Admin User & Role Management
// ---------------------------------------------------------------------------

export function listAllUsersAdmin(): AdminUserRecord[] {
  const rows = db
    .prepare(`
      SELECT
        u.id,
        u.email,
        u.institute_id,
        u.account_status,
        u.created_at,
        p.full_name,
        p.enrollment_no,
        p.department_id,
        d.name AS department_name,
        p.designation,
        p.phone
      FROM users u
      LEFT JOIN profiles p ON p.id = u.id
      LEFT JOIN departments d ON d.id = p.department_id
      ORDER BY u.created_at DESC
    `)
    .all() as Array<{
    id: string;
    email: string;
    institute_id: string | null;
    account_status: AccountStatus;
    created_at: string;
    full_name: string | null;
    enrollment_no: string | null;
    department_id: string | null;
    department_name: string | null;
    designation: string | null;
    phone: string | null;
  }>;

  const roleStmt = db.prepare('SELECT role FROM user_roles WHERE user_id = ?');
  const providerStmt = db.prepare('SELECT DISTINCT provider FROM auth_identities WHERE user_id = ?');

  return rows.map((u) => {
    const roles = (roleStmt.all(u.id) as Array<{ role: AppRole }>).map((r) => r.role);
    const providers = (providerStmt.all(u.id) as Array<{ provider: 'google' | 'local' }>).map(
      (p) => p.provider,
    );
    return {
      ...u,
      roles: roles.length > 0 ? roles : ['student'],
      linked_providers: providers,
    };
  });
}

export function listFacultyDirectory(): Array<{ id: string; full_name: string; email: string; department_name: string | null }> {
  return db
    .prepare(`
      SELECT
        u.id,
        COALESCE(p.full_name, u.email) AS full_name,
        u.email,
        d.name AS department_name
      FROM users u
      JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'faculty'
      LEFT JOIN profiles p ON p.id = u.id
      LEFT JOIN departments d ON d.id = p.department_id
      WHERE u.account_status = 'active'
      ORDER BY full_name ASC
    `)
    .all() as Array<{ id: string; full_name: string; email: string; department_name: string | null }>;
}

export function adminUpdateUser(params: {
  targetUserId: string;
  actorUserId: string;
  roles?: AppRole[];
  account_status?: AccountStatus;
  department_id?: string | null;
  designation?: string | null;
}): AdminUserRecord {
  const existing = db
    .prepare('SELECT id, account_status FROM users WHERE id = ?')
    .get(params.targetUserId) as { id: string; account_status: AccountStatus } | undefined;
  if (!existing) throw new Error('User not found.');

  if (params.roles) {
    const currentAdmins = db
      .prepare("SELECT COUNT(*) AS count FROM user_roles WHERE role = 'admin'")
      .get() as { count: number };
    const targetIsAdmin = Boolean(
      db
        .prepare("SELECT 1 FROM user_roles WHERE user_id = ? AND role = 'admin'")
        .get(params.targetUserId),
    );
    if (targetIsAdmin && !params.roles.includes('admin') && currentAdmins.count <= 1) {
      throw new Error('Cannot remove the admin role from the last administrator account.');
    }
    if (params.targetUserId === params.actorUserId && !params.roles.includes('admin')) {
      throw new Error('You cannot remove your own administrator role.');
    }
  }

  db.exec('BEGIN');
  try {
    if (params.roles) {
      db.prepare('DELETE FROM user_roles WHERE user_id = ?').run(params.targetUserId);
      const insertRole = db.prepare('INSERT INTO user_roles (user_id, role) VALUES (?, ?)');
      for (const role of Array.from(new Set(params.roles))) {
        insertRole.run(params.targetUserId, role);
      }
    }
    if (params.account_status) {
      db.prepare('UPDATE users SET account_status = ? WHERE id = ?').run(
        params.account_status,
        params.targetUserId,
      );
    }
    if (params.department_id !== undefined || params.designation !== undefined) {
      db.prepare(`
        UPDATE profiles SET
          department_id = CASE WHEN ? THEN ? ELSE department_id END,
          designation = CASE WHEN ? THEN ? ELSE designation END,
          updated_at = ?
        WHERE id = ?
      `).run(
        params.department_id !== undefined ? 1 : 0,
        params.department_id?.trim() || null,
        params.designation !== undefined ? 1 : 0,
        params.designation?.trim() || null,
        new Date().toISOString(),
        params.targetUserId,
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  const all = listAllUsersAdmin();
  const updated = all.find((u) => u.id === params.targetUserId);
  if (!updated) throw new Error('Unable to reload updated user.');
  return updated;
}

// ---------------------------------------------------------------------------
// Faculty Portal Scoped Queries
// ---------------------------------------------------------------------------

export function assignIssueToFaculty(
  issueId: string,
  facultyUserId: string | null,
  actorId: string,
): Issue {
  const issue = db.prepare('SELECT id, ticket_id, status FROM issues WHERE id = ?').get(issueId) as
    | { id: string; ticket_id: string; status: IssueStatus }
    | undefined;
  if (!issue) throw new Error('Ticket not found.');

  let facultyName: string | null = null;
  if (facultyUserId) {
    const fac = db
      .prepare(`
        SELECT u.id, COALESCE(p.full_name, u.email) AS full_name
        FROM users u
        JOIN user_roles ur ON ur.user_id = u.id AND ur.role = 'faculty'
        LEFT JOIN profiles p ON p.id = u.id
        WHERE u.id = ?
      `)
      .get(facultyUserId) as { id: string; full_name: string } | undefined;
    if (!fac) throw new Error('Selected faculty member was not found.');
    facultyName = fac.full_name;
  }

  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    db.prepare('UPDATE issues SET assigned_faculty_id = ?, updated_at = ? WHERE id = ?').run(
      facultyUserId,
      now,
      issueId,
    );
    db.prepare(
      'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(
      crypto.randomUUID(),
      issueId,
      issue.status,
      facultyName ? `Assigned faculty reviewer: ${facultyName}` : 'Faculty reviewer unassigned',
      actorId,
      now,
    );
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (facultyUserId) {
    createNotification({
      userId: facultyUserId,
      title: `Complaint ${issue.ticket_id} assigned for review`,
      message: 'An administrator assigned a campus complaint to your faculty queue.',
      type: 'complaint',
      link: '/faculty/complaints',
    });
  }

  const updated = getIssueById(issueId);
  if (!updated) throw new Error('Failed to reload issue.');
  return updated;
}

export function listFacultyScopedIssues(facultyUserId: string): Issue[] {
  const facProfile = db
    .prepare('SELECT department_id FROM profiles WHERE id = ?')
    .get(facultyUserId) as { department_id: string | null } | undefined;

  const rows = (
    facProfile?.department_id
      ? db
          .prepare(`${ISSUE_JOIN_SELECT} WHERE i.assigned_faculty_id = ? OR i.department_id = ? ORDER BY i.updated_at DESC`)
          .all(facultyUserId, facProfile.department_id)
      : db
          .prepare(`${ISSUE_JOIN_SELECT} WHERE i.assigned_faculty_id = ? ORDER BY i.updated_at DESC`)
          .all(facultyUserId)
  ) as unknown as JoinedIssueRow[];

  return rows.map((row) => mapJoinedIssue(row, false));
}

export function facultyUpdateIssueStatus(
  issueId: string,
  facultyUserId: string,
  status: 'acknowledged' | 'in_progress',
  note?: string,
): Issue {
  const existing = db
    .prepare('SELECT id, assigned_faculty_id, department_id, status, reporter_id, ticket_id FROM issues WHERE id = ?')
    .get(issueId) as
    | {
        id: string;
        assigned_faculty_id: string | null;
        department_id: string | null;
        status: IssueStatus;
        reporter_id: string | null;
        ticket_id: string;
      }
    | undefined;

  if (!existing) throw new Error('Ticket not found.');

  const facProfile = db
    .prepare('SELECT department_id FROM profiles WHERE id = ?')
    .get(facultyUserId) as { department_id: string | null } | undefined;

  const inScope =
    existing.assigned_faculty_id === facultyUserId ||
    (facProfile?.department_id && existing.department_id === facProfile.department_id);

  if (!inScope) {
    throw new Error('Access denied: this complaint is not assigned to your faculty scope.');
  }
  if (existing.status === 'resolved' || existing.status === 'completed') {
    throw new Error('Completed or resolved complaints cannot be moved back by faculty.');
  }

  const now = new Date().toISOString();
  const eventNote = note?.trim()
    ? `Faculty update: ${note.trim()}`
    : status === 'acknowledged'
      ? 'Acknowledged by faculty reviewer'
      : 'Marked in progress by faculty reviewer';

  db.exec('BEGIN');
  try {
    db.prepare('UPDATE issues SET status = ?, updated_at = ? WHERE id = ?').run(status, now, issueId);
    db.prepare(
      'INSERT INTO issue_events (id, issue_id, status, note, actor_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(crypto.randomUUID(), issueId, status, eventNote, facultyUserId, now);
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  if (existing.reporter_id) {
    createNotification({
      userId: existing.reporter_id,
      title: `Update on ${existing.ticket_id}`,
      message: eventNote,
      type: 'complaint',
      link: '/student/complaints',
    });
  }

  const updated = getIssueById(issueId, false);
  if (!updated) throw new Error('Failed to reload issue.');
  return updated;
}

export function listFacultyDepartmentRequests(facultyUserId: string): RegistrationRequest[] {
  const facProfile = db
    .prepare('SELECT department_id FROM profiles WHERE id = ?')
    .get(facultyUserId) as { department_id: string | null } | undefined;
  if (!facProfile?.department_id) return [];

  return db
    .prepare(`
      SELECT rr.*, d.name AS department_name, rp.full_name AS reviewed_by_name
      FROM registration_requests rr
      LEFT JOIN departments d ON d.id = rr.department_id
      LEFT JOIN profiles rp ON rp.id = rr.reviewed_by
      WHERE rr.department_id = ?
      ORDER BY rr.created_at DESC
      LIMIT 40
    `)
    .all(facProfile.department_id) as unknown as RegistrationRequest[];
}

export function getAdminPlatformOverview(): {
  pendingRegistrations: number;
  totalUsers: number;
  facultyCount: number;
  studentCount: number;
  announcementsCount: number;
  recentAuditCount: number;
} {
  const pendingReg = db
    .prepare("SELECT COUNT(*) AS count FROM registration_requests WHERE status = 'PENDING_APPROVAL'")
    .get() as { count: number };
  const users = db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number };
  const faculty = db
    .prepare("SELECT COUNT(*) AS count FROM user_roles WHERE role = 'faculty'")
    .get() as { count: number };
  const students = db
    .prepare("SELECT COUNT(*) AS count FROM user_roles WHERE role = 'student'")
    .get() as { count: number };
  const announcements = db.prepare('SELECT COUNT(*) AS count FROM announcements').get() as {
    count: number;
  };
  const auditCount = db.prepare('SELECT COUNT(*) AS count FROM audit_logs').get() as {
    count: number;
  };

  return {
    pendingRegistrations: pendingReg.count,
    totalUsers: users.count,
    facultyCount: faculty.count,
    studentCount: students.count,
    announcementsCount: announcements.count,
    recentAuditCount: auditCount.count,
  };
}

