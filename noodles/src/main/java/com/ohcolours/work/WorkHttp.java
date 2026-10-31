package com.ohcolours.work;

import java.util.Map;

public final class WorkHttp extends RuntimeException {
    public final int status;
    public final Map<String, Object> body;

    public WorkHttp(int status, String message) {
        super(message);
        this.status = status;
        this.body = Map.of("message", message);
    }

    public static WorkHttp fail(String message) {
        return new WorkHttp(400, message);
    }

    public static WorkHttp fail(String message, int status) {
        return new WorkHttp(status, message);
    }
}
