<?php
declare(strict_types=1);

/**
 * PDO connection (SQLite by default) plus automatic schema creation.
 */
final class Database
{
    private static ?PDO $pdo = null;

    public static function pdo(): PDO
    {
        if (self::$pdo instanceof PDO) {
            return self::$pdo;
        }

        $path = (string) config('db_path');
        $dir = dirname($path);
        if (!is_dir($dir)) {
            mkdir($dir, 0750, true);
        }

        $pdo = new PDO('sqlite:' . $path, null, null, [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
            PDO::ATTR_STATEMENT_CLASS    => [OneRowStatement::class],
        ]);
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA journal_mode = WAL');

        self::migrate($pdo);
        self::$pdo = $pdo;
        return $pdo;
    }

    /** Create tables if they do not exist. Safe to run on every request. */
    private static function migrate(PDO $pdo): void
    {
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS contact_messages (
                id          INTEGER PRIMARY KEY AUTOINCREMENT,
                name        TEXT    NOT NULL,
                email       TEXT    NOT NULL,
                subject     TEXT    NOT NULL,
                message     TEXT    NOT NULL,
                ip          TEXT    NOT NULL DEFAULT '',
                user_agent  TEXT    NOT NULL DEFAULT '',
                is_read     INTEGER NOT NULL DEFAULT 0,
                created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
            )
        SQL);

        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_contact_ip_created ON contact_messages (ip, created_at)');

        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS app_settings (
                setting_key   TEXT PRIMARY KEY,
                setting_value TEXT NOT NULL,
                updated_at    TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);

        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS ai_requests (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                ip         TEXT NOT NULL,
                status     INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_ai_ip_created ON ai_requests (ip, created_at)');

        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS admin_users (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                username      TEXT NOT NULL UNIQUE,
                password_hash TEXT NOT NULL,
                created_at    TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);
        $cols = array_column($pdo->query('PRAGMA table_info(admin_users)')->fetchAll(), 'name');
        if (!in_array('last_login_at', $cols, true)) {
            $pdo->exec('ALTER TABLE admin_users ADD COLUMN last_login_at TEXT');
        }

        // Privacy-friendly page view counts: one row per day and path, no visitor data.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS page_views (
                day   TEXT NOT NULL,
                path  TEXT NOT NULL,
                views INTEGER NOT NULL DEFAULT 0,
                PRIMARY KEY (day, path)
            )
        SQL);

        // What admins did in the panel.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS admin_log (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                admin      TEXT NOT NULL,
                action     TEXT NOT NULL,
                details    TEXT NOT NULL DEFAULT '',
                ip         TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);

        // Failed sign-in attempts, for throttling password guessing.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS login_attempts (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                ip         TEXT NOT NULL,
                username   TEXT NOT NULL DEFAULT '',
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_login_ip_created ON login_attempts (ip, created_at)');

        // Plans saved from the web app and the mobile apps. owner = SHA-256 of the device's
        // random client id, so the raw id (which lets a device update its plans) is never stored.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS plans (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                owner      TEXT NOT NULL,
                plan_id    TEXT NOT NULL,
                source     TEXT NOT NULL DEFAULT 'web',
                name       TEXT NOT NULL DEFAULT '',
                data       TEXT NOT NULL,
                size       INTEGER NOT NULL DEFAULT 0,
                floors     INTEGER NOT NULL DEFAULT 1,
                rooms      INTEGER NOT NULL DEFAULT 0,
                walls      INTEGER NOT NULL DEFAULT 0,
                items      INTEGER NOT NULL DEFAULT 0,
                area_m2    REAL NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now')),
                UNIQUE (owner, plan_id)
            )
        SQL);
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_plans_updated ON plans (updated_at)');

        // Generic per-IP request counter for public write APIs.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS api_hits (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                ip         TEXT NOT NULL,
                bucket     TEXT NOT NULL,
                created_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_api_hits ON api_hits (bucket, ip, created_at)');

        // Notes from the web app and the mobile apps. Each device sends its whole notes
        // list; the server keeps exactly that list (owner = same hash as plans).
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS notes (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                owner      TEXT NOT NULL,
                source     TEXT NOT NULL DEFAULT 'web',
                title      TEXT NOT NULL DEFAULT '',
                content    TEXT NOT NULL DEFAULT '',
                category   TEXT NOT NULL DEFAULT '',
                note_time  TEXT NOT NULL DEFAULT '',
                synced_at  TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);
        $pdo->exec('CREATE INDEX IF NOT EXISTS idx_notes_owner ON notes (owner)');

        // Web app accounts (Sign in with Google). google_sub is Google's stable account id.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS users (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                google_sub    TEXT NOT NULL UNIQUE,
                email         TEXT NOT NULL,
                name          TEXT NOT NULL DEFAULT '',
                picture       TEXT NOT NULL DEFAULT '',
                created_at    TEXT NOT NULL DEFAULT (datetime('now')),
                last_login_at TEXT
            )
        SQL);
        // "Keep me signed in" tokens; only a SHA-256 hash of each token is stored.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS user_sessions (
                id         INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                token_hash TEXT NOT NULL UNIQUE,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                expires_at TEXT NOT NULL
            )
        SQL);
        // Accounts from the Android/iOS apps (Firebase Authentication, see AppAccounts.php). Those that
        // don't use Google have 'firebase:<uid>' as google_sub.
        $cols = array_column($pdo->query('PRAGMA table_info(users)')->fetchAll(), 'name');
        if (!in_array('firebase_uid', $cols, true)) {
            $pdo->exec('ALTER TABLE users ADD COLUMN firebase_uid TEXT');
        }
        if (!in_array('email_verified', $cols, true)) {
            $pdo->exec('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1');
        }
        if (!in_array('provider', $cols, true)) {
            $pdo->exec("ALTER TABLE users ADD COLUMN provider TEXT NOT NULL DEFAULT ''"); // last sign-in: google, password or apple
        }
        $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_firebase ON users (firebase_uid)');
        // Which account each phone is signed in to. owner = same hash as plans.
        $pdo->exec(<<<SQL
            CREATE TABLE IF NOT EXISTS app_devices (
                owner   TEXT PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                source  TEXT NOT NULL,
                seen_at TEXT NOT NULL DEFAULT (datetime('now'))
            )
        SQL);
        // Plans and notes saved from the web app belong to the signed-in user.
        foreach (['plans', 'notes'] as $table) {
            $cols = array_column($pdo->query("PRAGMA table_info($table)")->fetchAll(), 'name');
            if (!in_array('user_id', $cols, true)) {
                $pdo->exec("ALTER TABLE $table ADD COLUMN user_id INTEGER");
            }
            $pdo->exec("CREATE INDEX IF NOT EXISTS idx_{$table}_user ON $table (user_id)");
        }
        // Plans that follow an app account between phones.
        PlanSync::migrate($pdo);
        AccountDeletion::migrate($pdo);
    }
}

/**
 * fetch() and fetchColumn() read one row and close the query. A query left open keeps SQLite's snapshot,
 * and the next write in the same request then fails at once with "database is locked" if another request
 * wrote in between. For several rows use fetchAll().
 */
final class OneRowStatement extends PDOStatement
{
    protected function __construct()
    {
    }

    public function fetch(int $mode = PDO::FETCH_DEFAULT, int $cursorOrientation = PDO::FETCH_ORI_NEXT, int $cursorOffset = 0): mixed
    {
        $row = parent::fetch($mode, $cursorOrientation, $cursorOffset);
        $this->closeCursor();
        return $row;
    }

    public function fetchColumn(int $column = 0): mixed
    {
        $value = parent::fetchColumn($column);
        $this->closeCursor();
        return $value;
    }
}
