<?php
declare(strict_types=1);

/**
 * Plans that follow an app account from phone to phone (/api/v1/plans.php, source android|ios).
 *
 * Guests keep plans under their phone's key (PlanStore::ownerHash of its private id). Once a phone is
 * signed in (AppAccounts, `app_devices`), its plans are stored under a key of the account and the app
 * instead, one row per plan, so every phone of that account works on the same row. Android and iOS
 * plans stay apart, and web app plans are never included. The web app shows its signed-in user these
 * plans (webList, get) but never changes them: the website keeps a copy of its own.
 *
 * Phone clocks decide nothing. Every row has a `version` set here; a phone says which version its
 * change is based on, and a change based on another one is refused (412) instead of overwriting it.
 * Deleted plans are remembered with their last version, so numbers are never used twice.
 */
final class PlanSync
{
    public const SOURCES = ['android', 'ios'];

    private static function q(string $sql, array $params = [], ?PDO $pdo = null): PDOStatement
    {
        $st = ($pdo ?? Database::pdo())->prepare($sql);
        $st->execute($params);
        return $st;
    }

    public static function accountKey(int $userId, string $source): string
    {
        return PlanStore::ownerHash('app:' . $userId . ':' . $source);
    }

    /** The account this phone is signed in to with this app, or null (a guest). */
    public static function account(string $phoneKey, string $source): ?int
    {
        $id = self::q('SELECT user_id FROM app_devices WHERE owner = :o AND source = :s', ['o' => $phoneKey, 's' => $source])->fetchColumn();
        return $id === false ? null : (int) $id;
    }

    /** Which app this phone signed in with, or null (a guest). */
    public static function sourceOf(string $phoneKey): ?string
    {
        $source = self::q('SELECT source FROM app_devices WHERE owner = :o', ['o' => $phoneKey])->fetchColumn();
        return $source === false ? null : (string) $source;
    }

    /** @return array{plans: list<array>, deleted: list<array>} updatedAt is our own time, for display. */
    public static function list(int $userId, string $source): array
    {
        $plans = self::q(
            "SELECT plan_id id, name, version, CAST(strftime('%s', updated_at) AS INTEGER) * 1000 updatedAt, source, format
             FROM plans WHERE owner = :o ORDER BY updated_at DESC, id DESC",
            ['o' => self::accountKey($userId, $source)]
        )->fetchAll();
        $deleted = self::q('SELECT plan_id id FROM plan_deletions WHERE user_id = :u AND source = :s ORDER BY deleted_at DESC', ['u' => $userId, 's' => $source])->fetchAll();
        return [
            'plans'   => array_map(static fn (array $p): array => ['version' => (int) $p['version'], 'updatedAt' => (int) $p['updatedAt']] + $p, $plans),
            'deleted' => $deleted,
        ];
    }

    /** The account's plans from both apps, for the web app's Saved Plans. */
    public static function webList(int $userId): array
    {
        $plans = self::q(
            "SELECT plan_id id, name, source, version, floors, rooms, strftime('%Y-%m-%dT%H:%M:%SZ', updated_at) modifiedAt FROM plans
             WHERE owner IN (:a, :i) ORDER BY updated_at DESC, id DESC",
            ['a' => self::accountKey($userId, 'android'), 'i' => self::accountKey($userId, 'ios')]
        )->fetchAll();
        return array_map(static fn (array $p): array => ['version' => (int) $p['version'], 'floors' => (int) $p['floors'], 'rooms' => (int) $p['rooms']] + $p, $plans);
    }

    /** One plan as [version, JSON text], or null. */
    public static function get(int $userId, string $source, string $planId): ?array
    {
        $row = self::q('SELECT version, data FROM plans WHERE owner = :o AND plan_id = :p', ['o' => self::accountKey($userId, $source), 'p' => $planId])->fetch();
        // Until December 2026 empty objects were stored as []; the apps expect {} here.
        return $row ? [(int) $row['version'], str_replace('"metadata":[]', '"metadata":{}', (string) $row['data'])] : null;
    }

    /**
     * Save a plan from a phone. Returns [HTTP status, reply].
     * $base: the version the phone last saw, null for a plan it believes is new, or false when it
     * sent none (guests and older apps): then the last save wins.
     */
    public static function save(string $phoneKey, ?int $userId, string $source, string $planId, array $plan, string $json, int|null|false $base): array
    {
        return self::atomic(static function () use ($phoneKey, $userId, $source, $planId, $plan, $json, $base): array {
            $owner = $userId === null ? $phoneKey : self::accountKey($userId, $source);
            $row = self::q('SELECT id, version, data FROM plans WHERE owner = :o AND plan_id = :p', ['o' => $owner, 'p' => $planId])->fetch();
            $checked = $userId !== null && $base !== false;
            $last = 0;
            if ($row) {
                $version = (int) $row['version'];
                if (self::sameContent((string) $row['data'], $json)) {
                    self::q('UPDATE plans SET data = :d, size = :z WHERE id = :id AND data <> :d', ['d' => $json, 'z' => strlen($json), 'id' => $row['id']]);
                    return [200, ['ok' => true, 'id' => (int) $row['id'], 'version' => $version]];
                }
                if ($checked && $base !== $version) {
                    return [412, ['ok' => false, 'error' => 'This plan was changed on another phone.', 'conflict' => true, 'version' => $version]];
                }
                $last = $version;
            } else {
                $gone = $userId === null ? false : self::q('SELECT version FROM plan_deletions WHERE user_id = :u AND source = :s AND plan_id = :p', ['u' => $userId, 's' => $source, 'p' => $planId])->fetchColumn();
                if ($gone !== false && $checked && $base !== null) {
                    return [412, ['ok' => false, 'error' => 'This plan was deleted on another phone.', 'conflict' => true, 'deleted' => true]];
                }
                if (PlanStore::countForOwner($owner) >= PlanStore::MAX_PER_OWNER) {
                    return [409, ['ok' => false, 'error' => ($userId === null ? 'This device' : 'Your account') . ' has reached the limit of ' . PlanStore::MAX_PER_OWNER . ' saved plans.']];
                }
                // Above every number a phone may still know, also if the plan was removed in the admin panel.
                $last = max((int) $gone, is_int($base) ? $base : 0);
                if ($gone !== false) {
                    self::q('DELETE FROM plan_deletions WHERE user_id = :u AND source = :s AND plan_id = :p', ['u' => $userId, 's' => $source, 'p' => $planId]);
                }
            }
            $id = PlanStore::save($owner, $planId, $source, $plan, $json, $userId);
            self::q('UPDATE plans SET version = :v, format = :f WHERE id = :id', ['v' => $last + 1, 'f' => self::format($plan), 'id' => $id]);
            return [200, ['ok' => true, 'id' => $id, 'version' => $last + 1]];
        });
    }

    /** Delete one of the account's plans and remember it for its other phones. True if there was one. */
    public static function delete(int $userId, string $source, string $planId): bool
    {
        return self::atomic(static function () use ($userId, $source, $planId): bool {
            $row = self::q('SELECT id, version FROM plans WHERE owner = :o AND plan_id = :p', ['o' => self::accountKey($userId, $source), 'p' => $planId])->fetch();
            if (!$row) {
                return false;
            }
            self::q('DELETE FROM plans WHERE id = :id', ['id' => $row['id']]);
            self::remember(Database::pdo(), $userId, $source, $planId, (int) $row['version']);
            return true;
        });
    }

    /** At sign-in, inside its transaction: what this phone saved as a guest joins the account. */
    public static function adopt(string $phoneKey, int $userId): void
    {
        self::moveToAccount(Database::pdo(), $userId, "owner = :o AND (user_id IS NULL OR user_id = :u)", ['o' => $phoneKey, 'u' => $userId], true);
    }

    /** Two accounts turned out to be one person: plans and deletions go to $to. Rows still carry $from. */
    public static function mergeAccounts(int $from, int $to): void
    {
        $pdo = Database::pdo();
        self::moveToAccount($pdo, $to, 'user_id = :u', ['u' => $from], true);
        foreach (self::q('SELECT source, plan_id, version FROM plan_deletions WHERE user_id = :u', ['u' => $from])->fetchAll() as $d) {
            if (!self::q('SELECT 1 FROM plans WHERE owner = :o AND plan_id = :p', ['o' => self::accountKey($to, $d['source']), 'p' => $d['plan_id']])->fetchColumn()) {
                self::remember($pdo, $to, $d['source'], $d['plan_id'], (int) $d['version']);
            }
        }
        self::q('DELETE FROM plan_deletions WHERE user_id = :u', ['u' => $from]);
    }

    /** New columns and tables; moves plans that signed-in phones saved before under the accounts' keys. */
    public static function migrate(PDO $pdo): void
    {
        $has = static fn (): bool => in_array('version', array_column($pdo->query('PRAGMA table_info(plans)')->fetchAll(), 'name'), true);
        if ($has()) {
            return;
        }
        self::backUp($pdo);
        $pdo->exec('BEGIN IMMEDIATE');
        try {
            if (!$has()) { // another request may have been first
                $pdo->exec(<<<SQL
                    CREATE TABLE IF NOT EXISTS plan_deletions (
                        user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        source     TEXT NOT NULL,
                        plan_id    TEXT NOT NULL,
                        version    INTEGER NOT NULL,
                        deleted_at TEXT NOT NULL DEFAULT (datetime('now')),
                        PRIMARY KEY (user_id, source, plan_id)
                    )
                SQL);
                $pdo->exec("ALTER TABLE plans ADD COLUMN format TEXT NOT NULL DEFAULT ''");
                $pdo->exec('ALTER TABLE plans ADD COLUMN version INTEGER NOT NULL DEFAULT 1');
                foreach ($pdo->query("SELECT id FROM plans WHERE source <> 'web'")->fetchAll(PDO::FETCH_COLUMN) as $id) {
                    $plan = json_decode((string) self::q('SELECT data FROM plans WHERE id = :id', ['id' => $id], $pdo)->fetchColumn(), true);
                    self::q('UPDATE plans SET format = :f WHERE id = :id', ['f' => self::format(is_array($plan) ? $plan : []), 'id' => $id], $pdo);
                }
                // Accounts removed since then leave no plans behind, but check: a deletion needs its user.
                foreach ($pdo->query('SELECT DISTINCT p.user_id FROM plans p JOIN users u ON u.id = p.user_id')->fetchAll(PDO::FETCH_COLUMN) as $user) {
                    self::moveToAccount($pdo, (int) $user, 'user_id = :u', ['u' => $user], false);
                }
            }
            $pdo->exec('COMMIT');
        } catch (Throwable $e) {
            $pdo->exec('ROLLBACK');
            throw $e;
        }
    }

    /**
     * A copy of the whole database next to it, once, before phones' plans are moved. It holds personal
     * data: delete it when the upgrade has proved itself.
     */
    private static function backUp(PDO $pdo): void
    {
        $file = (string) ($pdo->query('PRAGMA database_list')->fetch()['file'] ?? '');
        $copy = preg_replace('/\.sqlite$/', '', $file) . '-before-plan-sync.sqlite';
        if ($file === '' || is_file($copy) || !$pdo->query("SELECT 1 FROM plans WHERE source <> 'web' LIMIT 1")->fetchColumn()) {
            return;
        }
        try {
            $pdo->exec('VACUUM INTO ' . $pdo->quote($copy));
            @chmod($copy, 0600);
        } catch (Throwable $e) {
            // Two first requests at once, or a full disk: the upgrade itself is still one transaction.
            error_log('PlanSync backup: ' . $e->getMessage());
        }
    }

    /**
     * Put the app plans matching $where under the account's key. If the account has a plan with the
     * same id, it stays: a different one becomes a second plan with a new id ($keepBoth), or the one
     * saved last wins (copies of one plan from two phones, before there were versions).
     */
    private static function moveToAccount(PDO $pdo, int $userId, string $where, array $params, bool $keepBoth): void
    {
        $rows = self::q("SELECT id, owner, plan_id, source, version, updated_at FROM plans WHERE source IN ('android', 'ios') AND ($where) ORDER BY updated_at, id", $params, $pdo)->fetchAll();
        foreach ($rows as $row) {
            $key = self::accountKey($userId, $row['source']);
            if ($row['owner'] === $key) {
                continue;
            }
            $who = ['u' => $userId, 's' => $row['source'], 'p' => $row['plan_id']];
            $data = static fn (int $id): string => (string) self::q('SELECT data FROM plans WHERE id = :id', ['id' => $id], $pdo)->fetchColumn();
            $theirs = self::q('SELECT id, version, updated_at FROM plans WHERE owner = :o AND plan_id = :p', ['o' => $key, 'p' => $row['plan_id']], $pdo)->fetch();
            if ($theirs && $keepBoth) {
                $json = $data((int) $row['id']);
                $plan = self::sameContent($data((int) $theirs['id']), $json) ? null : json_decode($json);
                if (!$plan instanceof stdClass) {
                    self::q('DELETE FROM plans WHERE id = :id', ['id' => $row['id']], $pdo);
                    continue;
                }
                $plan->id = self::uuid();
                $json = self::encode($plan);
                self::q('UPDATE plans SET owner = :o, user_id = :u, plan_id = :p, data = :d, size = :z, version = 1 WHERE id = :id',
                    ['o' => $key, 'u' => $userId, 'p' => $plan->id, 'd' => $json, 'z' => strlen($json), 'id' => $row['id']], $pdo);
                continue;
            }
            $version = (int) $row['version'];
            if ($theirs) {
                $older = $theirs['updated_at'] > $row['updated_at'] ? $row : $theirs;
                self::q('DELETE FROM plans WHERE id = :id', ['id' => $older['id']], $pdo);
                if ($older['id'] === $row['id']) {
                    continue;
                }
                $version = max($version, (int) $theirs['version']);
            }
            $gone = (int) self::q('SELECT version FROM plan_deletions WHERE user_id = :u AND source = :s AND plan_id = :p', $who, $pdo)->fetchColumn();
            self::q('DELETE FROM plan_deletions WHERE user_id = :u AND source = :s AND plan_id = :p', $who, $pdo);
            self::q('UPDATE plans SET owner = :o, user_id = :u, version = :v WHERE id = :id',
                ['o' => $key, 'u' => $userId, 'v' => max($version, $gone ? $gone + 1 : 1), 'id' => $row['id']], $pdo);
        }
    }

    private static function remember(PDO $pdo, int $userId, string $source, string $planId, int $version): void
    {
        self::q(
            "INSERT INTO plan_deletions (user_id, source, plan_id, version) VALUES (:u, :s, :p, :v)
             ON CONFLICT(user_id, source, plan_id) DO UPDATE SET version = MAX(version, excluded.version), deleted_at = datetime('now')",
            ['u' => $userId, 's' => $source, 'p' => $planId, 'v' => $version], $pdo
        );
    }

    /** "legacy" for the Flutter app's JSON (floors with elements), "native" for floors with walls and rooms. */
    private static function format(array $plan): string
    {
        foreach (is_array($plan['floors'] ?? null) ? $plan['floors'] : [] as $floor) {
            if (is_array($floor) && isset($floor['elements'])) {
                return 'legacy';
            }
        }
        return 'native';
    }

    /** JSON as the apps sent it: from objects, so {} stays {} and 1.0 stays 1.0. */
    public static function encode(mixed $value): string|false
    {
        return json_encode($value, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRESERVE_ZERO_FRACTION);
    }

    /** Whether two texts are the same plan. Older rows have [] for {} and 1 for 1.0, which doesn't count. */
    private static function sameContent(string $a, string $b): bool
    {
        $plain = static fn (string $json): string|false => json_encode(json_decode($json, true), JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        return $a === $b || $plain($a) === $plain($b);
    }

    private static function uuid(): string
    {
        $b = random_bytes(16);
        $b[6] = chr(ord($b[6]) & 0x0f | 0x40);
        $b[8] = chr(ord($b[8]) & 0x3f | 0x80);
        return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4));
    }

    /** Run $work so that two phones can't interleave. */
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
