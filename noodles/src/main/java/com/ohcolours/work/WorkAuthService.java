package com.ohcolours.work;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.sql.SQLException;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.Map;

@Service
public class WorkAuthService {
    static final String COOKIE = "__Host-c2clab_session";
    static final String LOCAL_COOKIE = "c2clab_session";
    private static final int ITERATIONS = 600_000;
    static final int SESSION_SECONDS = 30 * 24 * 60 * 60;
    private final String databaseUrl;
    private final boolean secureCookie;
    private final SecureRandom random = new SecureRandom();

    public WorkAuthService(@Value("${work.datasource.url}") String databaseUrl,
                           @Value("${work.cookie-secure:true}") boolean secureCookie) {
        this.databaseUrl = databaseUrl;
        this.secureCookie = secureCookie;
    }

    public String cookieName() {
        return secureCookie ? COOKIE : LOCAL_COOKIE;
    }

    public Map<String, Object> sessionMember(String token) {
        if (token == null || token.isBlank() || token.length() > 128) {
            return null;
        }
        try (WorkDb db = open()) {
            Map<String, Object> member = db.one("""
                    SELECT m.* FROM lan_sessions s JOIN work_members m ON m.id=s.member_id
                    WHERE s.hash=? AND s.expires>? AND m.active=1
                    """, sha256(token), Instant.now().getEpochSecond());
            return member;
        } catch (SQLException exception) {
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    public String login(String email, String password) {
        if (password == null || password.length() > 128) {
            return null;
        }
        String normalized = email == null ? "" : email.trim().toLowerCase();
        try (WorkDb db = open()) {
            Map<String, Object> member = member(db, normalized);
            Map<String, Object> account = member == null ? null : db.one("SELECT * FROM lan_accounts WHERE member_id=?", WorkRules.id(member.get("id")));
            String salt = account == null ? "00".repeat(16) : WorkRules.str(account.get("salt"));
            String digest = passwordHash(password == null ? "" : password, salt);
            if (account == null || !MessageDigest.isEqual(digest.getBytes(), WorkRules.str(account.get("digest")).getBytes())) {
                return null;
            }
            db.begin();
            Map<String, Object> current = member(db, normalized);
            Map<String, Object> latest = db.one("SELECT * FROM lan_accounts WHERE member_id=?", WorkRules.id(member.get("id")));
            if (current == null || WorkRules.id(current.get("id")) != WorkRules.id(member.get("id")) || latest == null || !WorkRules.str(latest.get("digest")).equals(WorkRules.str(account.get("digest")))) {
                db.rollback();
                return null;
            }
            byte[] raw = new byte[32];
            random.nextBytes(raw);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
            long now = Instant.now().getEpochSecond();
            db.update("DELETE FROM lan_sessions WHERE expires<=?", now);
            db.update("INSERT INTO lan_sessions(hash,member_id,expires) VALUES(?,?,?)", sha256(token), WorkRules.id(member.get("id")), now + SESSION_SECONDS);
            db.commit();
            return token;
        } catch (SQLException exception) {
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    public boolean activate(String token, String password) {
        if (password == null || token == null || password.length() < 12 || password.length() > 128 || token.length() < 20 || token.length() > 128) {
            return false;
        }
        String salt = HexFormat.of().formatHex(random.generateSeed(16));
        try (WorkDb db = open()) {
            db.begin();
            Map<String, Object> invite = db.one("SELECT * FROM lan_invites WHERE hash=? AND expires>?", sha256(token), Instant.now().getEpochSecond());
            if (invite == null) {
                db.rollback();
                return false;
            }
            Map<String, Object> member = member(db, WorkRules.str(invite.get("email")).toLowerCase());
            if (member == null || WorkRules.id(member.get("id")) != WorkRules.id(invite.get("member_id"))) {
                db.rollback();
                return false;
            }
            db.update("INSERT OR REPLACE INTO lan_accounts(member_id,salt,digest) VALUES(?,?,?)", WorkRules.id(member.get("id")), salt, passwordHash(password, salt));
            db.update("DELETE FROM lan_invites WHERE member_id=?", WorkRules.id(member.get("id")));
            db.update("DELETE FROM lan_sessions WHERE member_id=?", WorkRules.id(member.get("id")));
            db.commit();
            return true;
        } catch (SQLException exception) {
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    public void resetPassword(long memberId, String password) {
        if (password == null || password.length() < 12 || password.length() > 128) {
            throw WorkHttp.fail("密码需要 12 到 128 个字符");
        }
        String salt = HexFormat.of().formatHex(random.generateSeed(16));
        try (WorkDb db = open()) {
            Map<String, Object> member = db.one("SELECT id FROM work_members WHERE id=?", memberId);
            if (member == null) {
                throw WorkHttp.fail("人员不存在", 404);
            }
            db.begin();
            db.update("INSERT OR REPLACE INTO lan_accounts(member_id,salt,digest) VALUES(?,?,?)", memberId, salt, passwordHash(password, salt));
            db.update("DELETE FROM lan_sessions WHERE member_id=?", memberId);
            db.update("DELETE FROM lan_invites WHERE member_id=?", memberId);
            db.commit();
        } catch (WorkHttp http) {
            throw http;
        } catch (SQLException exception) {
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    public void logout(String token) {
        if (token == null || token.isBlank()) {
            return;
        }
        try (WorkDb db = open()) {
            db.update("DELETE FROM lan_sessions WHERE hash=?", sha256(token));
        } catch (SQLException exception) {
            throw new WorkHttp(503, "工作台数据暂不可用");
        }
    }

    public String cookie(String token, boolean clear) {
        String value = clear ? "" : token;
        int age = clear ? 0 : SESSION_SECONDS;
        String secure = secureCookie ? " Secure;" : "";
        return cookieName() + "=" + value + ";" + secure + " HttpOnly; SameSite=Strict; Path=/; Max-Age=" + age;
    }

    private Map<String, Object> member(WorkDb db, String email) throws SQLException {
        return db.one("SELECT * FROM work_members WHERE lower(email)=? AND active=1", email);
    }

    private WorkDb open() throws SQLException {
        return new WorkDb(databaseUrl);
    }

    static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes()));
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }

    static String passwordHash(String password, String salt) {
        try {
            PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), HexFormat.of().parseHex(salt), ITERATIONS, 256);
            byte[] digest = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(spec).getEncoded();
            return HexFormat.of().formatHex(digest);
        } catch (Exception exception) {
            throw new IllegalStateException(exception);
        }
    }
}
