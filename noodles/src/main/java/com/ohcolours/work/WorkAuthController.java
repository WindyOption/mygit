package com.ohcolours.work;

import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

@RestController
public class WorkAuthController {
    private final WorkAuthService auth;
    private final Map<String, List<Long>> attempts = new ConcurrentHashMap<>();

    public WorkAuthController(WorkAuthService auth) {
        this.auth = auth;
    }

    @GetMapping(value = "/login", produces = MediaType.TEXT_HTML_VALUE)
    public String loginPage(@RequestParam(name = "next", defaultValue = "/") String next) {
        return form(false, "", "", next);
    }

    @GetMapping(value = "/activate", produces = MediaType.TEXT_HTML_VALUE)
    public String activatePage(@RequestParam(name = "token", defaultValue = "") String token) {
        return form(true, token.length() > 128 ? token.substring(0, 128) : token, "");
    }

    @PostMapping(value = "/login", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> login(@RequestParam(name = "email", defaultValue = "") String email,
                                        @RequestParam(name = "password", defaultValue = "") String password,
                                        @RequestParam(name = "next", defaultValue = "/") String next,
                                        HttpServletRequest request) {
        if (!allowed(request)) {
            return html(429, form(false, "", "尝试次数过多，请 15 分钟后重试", next));
        }
        String token = auth.login(email, password);
        if (token == null) {
            return html(401, form(false, "", "邮箱、密码不正确，或账号尚未激活／已停用。", next));
        }
        return ResponseEntity.status(303).header("Set-Cookie", auth.cookie(token, false)).header("Location", WorkTaskLinks.destination(next)).body("");
    }

    @PostMapping(value = "/activate", produces = MediaType.TEXT_HTML_VALUE)
    public ResponseEntity<String> activate(@RequestParam(name = "token", defaultValue = "") String token,
                                           @RequestParam(name = "password", defaultValue = "") String password,
                                           @RequestParam(name = "confirm", defaultValue = "") String confirm,
                                           HttpServletRequest request) {
        if (!allowed(request)) {
            return html(429, form(true, token, "尝试次数过多，请 15 分钟后重试"));
        }
        String shown = token.length() > 128 ? token.substring(0, 128) : token;
        if (password.equals(confirm) && auth.activate(token, password)) {
            return html(200, form(false, "", "账号已激活，请登录。"));
        }
        return html(400, form(true, shown, "激活链接失效或密码不符合要求，请核对或联系管理员。"));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(HttpServletRequest request) {
        auth.logout(readCookie(request));
        return ResponseEntity.status(303).header("Set-Cookie", auth.cookie("", true)).header("Location", "/login").build();
    }

    private boolean allowed(HttpServletRequest request) {
        long now = System.currentTimeMillis();
        String ip = request.getRemoteAddr();
        synchronized (attempts) {
            attempts.entrySet().removeIf(entry -> entry.getValue().stream().noneMatch(time -> now - time < 900_000));
            int total = attempts.values().stream().mapToInt(List::size).sum();
            if (total >= 100) {
                return false;
            }
            List<Long> recent = attempts.computeIfAbsent(ip, key -> new ArrayList<>());
            recent.removeIf(time -> now - time >= 900_000);
            if (recent.size() >= 12) {
                return false;
            }
            recent.add(now);
            return true;
        }
    }

    static String readCookie(HttpServletRequest request) {
        Cookie[] cookies = request.getCookies();
        if (cookies == null) {
            return "";
        }
        String local = "";
        for (Cookie cookie : cookies) {
            if (WorkAuthService.COOKIE.equals(cookie.getName())) {
                return cookie.getValue();
            }
            if (WorkAuthService.LOCAL_COOKIE.equals(cookie.getName())) {
                local = cookie.getValue();
            }
        }
        return local;
    }

    private static ResponseEntity<String> html(int status, String body) {
        return ResponseEntity.status(status).contentType(MediaType.TEXT_HTML).body(body);
    }

    private static String form(boolean activation, String token, String message) {return form(activation,token,message,"/");}

    private static String form(boolean activation, String token, String message, String next) {
        String fields = activation
                ? "<input type=\"hidden\" name=\"token\" value=\"" + escape(token) + "\"><label>设置工作台密码（12–128 个字符）<input type=\"password\" name=\"password\" minlength=\"12\" maxlength=\"128\" autocomplete=\"new-password\" required></label><label>再次输入密码<input type=\"password\" name=\"confirm\" minlength=\"12\" maxlength=\"128\" autocomplete=\"new-password\" required></label>"
                : "<label>公司邮箱<input type=\"email\" name=\"email\" autocomplete=\"username\" required></label><label>工作台密码<input type=\"password\" name=\"password\" maxlength=\"128\" autocomplete=\"current-password\" required></label>";
        if(!activation)fields="<input type=\"hidden\" name=\"next\" value=\"" + escape(WorkTaskLinks.destination(next)) + "\">"+fields;
        return "<!doctype html><html lang=\"zh-CN\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><title>C2CLAB 登录</title><style>body{font:16px system-ui;background:#f4f7f5;color:#173c30}main{max-width:380px;margin:8vh auto;padding:32px;background:white;border-radius:16px}label{display:block;margin:18px 0}input{box-sizing:border-box;width:100%;padding:12px;font:inherit;border:1px solid #b7c9c0;border-radius:6px}button{padding:12px;width:100%;font:inherit;background:#175c46;color:white;border:0;border-radius:6px}p{line-height:1.6}.error{color:#ad301e}</style><main><h1>C2CLAB</h1><p class=\"error\">" + escape(message) + "</p><form method=\"post\" action=\"" + (activation ? "/activate" : "/login") + "\">" + fields + "<button>" + (activation ? "激活账号" : "登录") + "</button></form><p>仅限已受邀员工。<br>忘记密码请联系管理员重新发送激活邮件。</p></main></html>";
    }

    private static String escape(String value) {
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
