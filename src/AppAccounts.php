<?php
declare(strict_types=1);

/**
 * People who sign in to the Android/iOS apps.
 *
 * The apps sign in with Firebase Authentication (email + password, or Google). They send us the
 * signed ID token Firebase gives them; we check its signature against Google's published keys, so
 * nobody can claim another person's account. The account is stored in `users` next to web app
 * accounts, and `app_devices` remembers which account each phone is signed in to, so plans and notes
 * sent by that phone (see /api/v1/plans.php and notes.php) carry the user.
 *
 * Signed in, a phone can also download and delete the account's plans from the same kind of app
 * (PlanSync.php). It never gets access to web app plans.
 */
final class AppAccounts
{
    private const CERTS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
    private const CERTS_FILE = 'firebase_certs.json';

    private static function q(string $sql, array $params = []): PDOStatement
    {
        $st = Database::pdo()->prepare($sql);
        $st->execute($params);
        return $st;
    }

    public static function projectId(): string
    {
        return trim((string) config('firebase_project_id', ''));
    }

    /** The Firebase key browsers use, or '' when the web app offers only Google. */
    public static function webKey(): string
    {
        return self::projectId() === '' ? '' : trim((string) config('firebase_web_key', ''));
    }

    /** Returns the claims of a Firebase ID token for our project, or throws RuntimeException. */
    public static function verify(string $jwt, ?int $now = null): array
    {
        $project = self::projectId();
        if ($project === '') {
            throw new RuntimeException('No Firebase project is configured.');
        }
        $claims = GoogleAuth::signedClaims($jwt, self::CERTS_URL, self::CERTS_FILE);
        if (($claims['iss'] ?? '') !== 'https://securetoken.google.com/' . $project || ($claims['aud'] ?? '') !== $project) {
            throw new RuntimeException('Token is for another app.');
        }
        GoogleAuth::assertFresh($claims, $now ?? time());
        $uid = $claims['sub'] ?? null;
        if (!is_string($uid) || $uid === '' || strlen($uid) > 128) {
            throw new RuntimeException('Token has no account.');
        }
        return $claims;
    }

    /**
     * Create or update the account for verified claims and mark the phone as signed in to it.
     * $name is used only when the token has none yet (right after registering).
     */
    public static function signIn(string $owner, string $source, array $claims, string $name = ''): int
    {
        $pdo = Database::pdo();
        $pdo->exec('BEGIN IMMEDIATE'); // two first sign-ins at once must not create two accounts
        try {
            if (AccountDeletion::isBlocked($claims)) {
                throw new DomainException('This account was deleted.');
            }
            $id = self::upsert($claims, $name);
            self::q(
                "INSERT INTO app_devices (owner, user_id, source) VALUES (:o, :u, :s)
                 ON CONFLICT(owner) DO UPDATE SET user_id = excluded.user_id, source = excluded.source, seen_at = datetime('now')",
                ['o' => $owner, 'u' => $id, 's' => $source]
            );
            // What the phone saved before anyone signed in. Another user's data stays theirs.
            PlanSync::adopt($owner, $id);
            self::q('UPDATE notes SET user_id = :u WHERE owner = :o AND user_id IS NULL', ['u' => $id, 'o' => $owner]);
            $pdo->exec('COMMIT');
            return $id;
        } catch (Throwable $e) {
            $pdo->exec('ROLLBACK');
            throw $e;
        }
    }

    /** The same account in the web app: creates or updates it and returns its id. */
    public static function webSignIn(array $claims, string $name = ''): int
    {
        $pdo = Database::pdo();
        $pdo->exec('BEGIN IMMEDIATE');
        try {
            if (AccountDeletion::isBlocked($claims)) {
                throw new DomainException('This account was deleted.');
            }
            $id = self::upsert($claims, $name);
            $pdo->exec('COMMIT');
            return $id;
        } catch (Throwable $e) {
            $pdo->exec('ROLLBACK');
            throw $e;
        }
    }

    public static function signOut(string $owner): void
    {
        self::q('DELETE FROM app_devices WHERE owner = :o', ['o' => $owner]);
    }

    /** The account a phone is signed in to, or null. */
    public static function userFor(string $owner): ?int
    {
        $id = self::q('SELECT user_id FROM app_devices WHERE owner = :o', ['o' => $owner])->fetchColumn();
        return $id === false ? null : (int) $id;
    }

    /**
     * The Google account Firebase confirmed for this person, or null. Their web app account has the
     * same id. Never match on the email address: with a password account it may not be theirs.
     */
    public static function googleId(array $claims): ?string
    {
        $google = $claims['firebase']['identities']['google.com'][0] ?? null;
        return is_string($google) && preg_match('/^\d{1,40}$/', $google) ? $google : null;
    }

    private static function upsert(array $claims, string $name): int
    {
        $uid = $claims['sub'];
        $google = self::googleId($claims);

        $byUid = self::find('firebase_uid', $uid);
        $byGoogle = $google !== null ? self::find('google_sub', $google) : null;
        if ($byGoogle !== null && $byUid !== null && $byGoogle !== $byUid) {
            // Used both separately until now: keep the web account and move the app account's data to it.
            PlanSync::mergeAccounts($byUid, $byGoogle);
            foreach (['plans', 'notes', 'app_devices', 'user_sessions'] as $table) {
                self::q("UPDATE $table SET user_id = :to WHERE user_id = :from", ['to' => $byGoogle, 'from' => $byUid]);
            }
            self::q('DELETE FROM users WHERE id = :id', ['id' => $byUid]);
        }
        $id = $byGoogle ?? $byUid;
        if ($id === null) {
            self::q('INSERT INTO users (google_sub, email) VALUES (:s, :e)', ['s' => $google ?? 'firebase:' . $uid, 'e' => (string) $claims['email']]);
            $id = (int) Database::pdo()->lastInsertId();
        }

        $verified = ($claims['email_verified'] ?? false) === true;
        if ($verified && !(int) self::q('SELECT email_verified FROM users WHERE id = :id', ['id' => $id])->fetchColumn()) {
            // Until now anyone could have registered this address. Its owner has just proved it is theirs,
            // so browsers that were signed in before are signed out.
            self::q('DELETE FROM user_sessions WHERE user_id = :id', ['id' => $id]);
        }
        $provider = ['google.com' => 'google', 'apple.com' => 'apple', 'password' => 'password'][$claims['firebase']['sign_in_provider'] ?? ''] ?? '';
        $tokenName = trim((string) ($claims['name'] ?? ''));
        $picture = (string) ($claims['picture'] ?? '');
        self::q(
            "UPDATE users SET firebase_uid = :uid, google_sub = COALESCE(:g, google_sub), email = :e, email_verified = :v,
               name = COALESCE(NULLIF(:n, ''), name), picture = COALESCE(NULLIF(:p, ''), picture),
               provider = COALESCE(NULLIF(:w, ''), provider), last_login_at = datetime('now')
             WHERE id = :id",
            [
                'uid' => $uid, 'g' => $google, 'e' => mb_substr((string) $claims['email'], 0, 190),
                'v' => $verified ? 1 : 0, 'w' => $provider,
                'n' => mb_substr($tokenName !== '' ? $tokenName : trim($name), 0, 120),
                'p' => preg_match('#^https://[a-z0-9.-]+\.googleusercontent\.com/#i', $picture) ? $picture : '', 'id' => $id,
            ]
        );
        return $id;
    }

    private static function find(string $column, string $value): ?int
    {
        $id = self::q("SELECT id FROM users WHERE $column = :v", ['v' => $value])->fetchColumn();
        return $id === false ? null : (int) $id;
    }
}
