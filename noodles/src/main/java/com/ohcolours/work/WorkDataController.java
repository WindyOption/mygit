package com.ohcolours.work;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class WorkDataController {
    private static final ObjectMapper JSON = new ObjectMapper();
    private final WorkAuthService auth;
    private final WorkApiService api;

    public WorkDataController(WorkAuthService auth, WorkApiService api) {
        this.auth = auth;
        this.api = api;
    }

    @GetMapping("/api/data")
    public ResponseEntity<Map<String, Object>> get(HttpServletRequest request) {
        try {
            Actor actor = actor(request);
            return ResponseEntity.ok(api.read(actor.session(), actor.effective()));
        } catch (WorkHttp http) {
            return ResponseEntity.status(http.status).body(http.body);
        }
    }

    @PostMapping("/api/data")
    public ResponseEntity<Map<String, Object>> post(HttpServletRequest request) {
        try {
            Actor actor = actor(request);
            if (request.getContentLengthLong() > 1_048_576) {
                throw WorkHttp.fail("内容过大", 413);
            }
            Map<String, Object> body = JSON.readValue(request.getInputStream(), JSON.getTypeFactory().constructMapType(java.util.LinkedHashMap.class, String.class, Object.class));
            return ResponseEntity.ok(api.write(actor.session(), actor.effective(), body));
        } catch (WorkHttp http) {
            if (http.status == 401) {
                return ResponseEntity.status(401).body(Map.of("error", "unauthorized"));
            }
            return ResponseEntity.status(http.status).body(http.body);
        } catch (Exception exception) {
            return ResponseEntity.status(400).body(Map.of("message", "请求无效"));
        }
    }

    private Actor actor(HttpServletRequest request) {
        Map<String, Object> session = auth.sessionMember(WorkAuthController.readCookie(request));
        if (session == null) {
            throw new WorkHttp(401, "未登录或账号未获授权");
        }
        String testId = request.getHeader("x-c2clab-test-member");
        if (testId != null && !testId.isBlank() && WorkRules.hasRole(session, "admin")) {
            if (!testId.matches("\\d+")) {
                throw new WorkHttp(401, "未登录或账号未获授权");
            }
            Map<String, Object> switched = api.memberById(Long.parseLong(testId));
            if (switched == null) {
                throw new WorkHttp(401, "未登录或账号未获授权");
            }
            return new Actor(session, switched);
        }
        return new Actor(session, session);
    }

    private record Actor(Map<String, Object> session, Map<String, Object> effective) {
    }
}
