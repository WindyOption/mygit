package com.ohcolours.work;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** 每次请求单独打开工作台 SQLite，不接入主站的 H2 数据源。 */
public final class WorkDb implements AutoCloseable {
    private final Connection connection;
    private int transactionDepth;

    public WorkDb(String url) throws SQLException {
        connection = DriverManager.getConnection(url);
        try (var statement = connection.createStatement()) {
            statement.execute("PRAGMA busy_timeout=8000");
        }
    }

    public List<Map<String, Object>> query(String sql, Object... args) throws SQLException {
        try (PreparedStatement statement = prepare(sql, args); ResultSet rows = statement.executeQuery()) {
            List<Map<String, Object>> result = new ArrayList<>();
            ResultSetMetaData meta = rows.getMetaData();
            while (rows.next()) {
                Map<String, Object> row = new LinkedHashMap<>();
                for (int i = 1; i <= meta.getColumnCount(); i++) {
                    row.put(meta.getColumnLabel(i), rows.getObject(i));
                }
                result.add(row);
            }
            return result;
        }
    }

    public Map<String, Object> one(String sql, Object... args) throws SQLException {
        List<Map<String, Object>> rows = query(sql, args);
        return rows.isEmpty() ? null : rows.get(0);
    }

    public int update(String sql, Object... args) throws SQLException {
        try (PreparedStatement statement = prepare(sql, args)) {
            return statement.executeUpdate();
        }
    }

    public void begin() throws SQLException {
        if (transactionDepth++ == 0) {
            try (var statement = connection.createStatement()) { statement.execute("BEGIN IMMEDIATE"); }
        }
    }

    public void schema(String sql) throws SQLException {
        try(var statement=connection.createStatement()){statement.execute(sql);}
    }

    public void commit() throws SQLException {
        if (transactionDepth > 0 && --transactionDepth == 0) {
            try (var statement = connection.createStatement()) { statement.execute("COMMIT"); }
        }
    }

    public void rollback() {
        try {
            if (transactionDepth > 0) {
                try (var statement = connection.createStatement()) { statement.execute("ROLLBACK"); }
                transactionDepth = 0;
            }
        } catch (SQLException ignored) {
            // 回滚失败时连接会在 close 时结束。
        }
    }

    private PreparedStatement prepare(String sql, Object... args) throws SQLException {
        PreparedStatement statement = connection.prepareStatement(sql);
        for (int i = 0; i < args.length; i++) {
            statement.setObject(i + 1, args[i]);
        }
        return statement;
    }

    @Override
    public void close() throws SQLException {
        rollback();
        connection.close();
    }
}
