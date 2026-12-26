<?php
declare(strict_types=1);

/**
 * Deletes a person's account with everything saved under it: from the apps (/api/v1/app-auth.php),
 * the web app (/api/v1/auth.php) and the admin panel. Admin logins (admin_users) are separate and
 * never touched.
 *
 * Other phones may still be signed in with Firebase and report the account again. So a scrambled
 * copy of the Firebase id is kept for a year: only someone who signed in after the deletion can
 * start a new account with it (AppAccounts::signIn).
 */
final class AccountDeletion
{
    public const RECENT_SECONDS = 600; // how fresh the sign-in that proves the request must be

    private static function q(string $sql, array $params = []): PDOStatement
    {
        $st = Database::pdo()->prepare($sql);
        $st->execute($params);
        return $st;
    }

    private static function scramble(string $firebaseUid): string
    {
        return hash('sha256', 'fpd-deleted|' . $firebaseUid);
    }

    /** Whether the person signed in, or confirmed, within the last ten minutes. */
    public static function isRecent(mixed $time): bool
    {
        return is_int($time) && $time >= time() - self::RECENT_SECONDS && $time <= time() + 120;
    }

    /** The app account proven by verified Firebase claims, and the same person's web account. */
    public static function fromApp(array $claims): void
    {
        $google = AppAccounts::googleId($claims);
        self::atomic(static function () use ($claims, $google): void {
            $ids = self::q('SELECT id FROM users WHERE firebase_uid = :u OR (:g IS NOT NULL AND google_sub = :g)', ['u' => $claims['sub'], 'g' => $google])->fetchAll(PDO::FETCH_COLUMN);
            self::block((string) $claims['sub']);
            array_map(static fn ($id) => self::remove((int) $id), $ids);
        });
        error_log('Account deletion: done from an app.');
    }

    /** One account by its id. Returns how much was removed. */
    public static function byId(int $id): array
    {
        return self::atomic(static fn (): array => self::remove($id));
    }

    /** True when this Firebase account was deleted and its token comes from a sign-in before that. */
    public static function isBlocked(array $claims): bool
    {
        $at = self::q('SELECT deleted_at FROM deleted_logins WHERE id = :i', ['i' => self::scramble((string) $claims['sub'])])->fetchColumn();
        return $at !== false && (int) ($claims['auth_time'] ?? 0) <= (int) $at;
    }

    public static function migrate(PDO $pdo): void
    {
        $pdo->exec('CREATE TABLE IF NOT EXISTS deleted_logins (id TEXT PRIMARY KEY, deleted_at INTEGER NOT NULL)');
    }

    private static function block(string $firebaseUid): void
    {
        self::q('INSERT INTO deleted_logins (id, deleted_at) VALUES (:i, :t) ON CONFLICT(id) DO UPDATE SET deleted_at = excluded.deleted_at', ['i' => self::scramble($firebaseUid), 't' => time()]);
        self::q('DELETE FROM deleted_logins WHERE deleted_at < :t', ['t' => time() - 366 * 86400]);
    }

    private static function remove(int $id): array
    {
        $uid = self::q('SELECT firebase_uid FROM users WHERE id = :id', ['id' => $id])->fetchColumn();
        if (is_string($uid) && $uid !== '') {
            self::block($uid);
        }
        $count = [];
        foreach (['plans', 'notes', 'plan_deletions', 'app_devices', 'user_sessions'] as $table) {
            $count[$table] = self::q("DELETE FROM $table WHERE user_id = :id", ['id' => $id])->rowCount();
        }
        self::q('DELETE FROM users WHERE id = :id', ['id' => $id]);
        return ['plans' => $count['plans'], 'notes' => $count['notes']];
    }

    private static function atomic(callable $work): mixed
    {
        $pdo = Database::pdo();
        $pdo->exec('BEGIN IMMEDIATE');
        try {
            $result = $work();
            $pdo->exec('COMMIT');
            return $result;
        } catch (Throwable $e) {
            $pdo->exec('ROLLBACK');
            throw $e;
        }
    }
}
