package com.ohcolours.noodles.utils;

import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.fasterxml.jackson.datatype.jsr310.ser.LocalDateTimeSerializer;
import org.springframework.boot.autoconfigure.jackson.Jackson2ObjectMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.format.DateTimeFormatter;

@Configuration
public class JacksonConfig {

    private static final String DATETIME_FORMAT = "yyyy-MM-dd HH:mm:ss";


    @Bean
    public Jackson2ObjectMapperBuilderCustomizer jsonCustomizer() {
        return builder -> {
            // 创建一个 JavaTimeModule 用于处理 Java 8 Date/Time API
            JavaTimeModule javaTimeModule = new JavaTimeModule();

            // 为 LocalDateTime 类型注册一个自定义的序列化器
            javaTimeModule.addSerializer(
                    java.time.LocalDateTime.class,
                    new LocalDateTimeSerializer(DateTimeFormatter.ofPattern(DATETIME_FORMAT))
            );

            // 为 LocalDateTime 类型注册一个自定义的反序列化器 (如果需要的话)
            // javaTimeModule.addDeserializer(
            //    java.time.LocalDateTime.class,
            //    new LocalDateTimeDeserializer(DateTimeFormatter.ofPattern(DATETIME_FORMAT))
            // );

            builder.modules(javaTimeModule); // 注册模块

            // 你也可以在这里直接设置日期格式，但这通常对 java.util.Date 更有效
            // builder.simpleDateFormat(DATETIME_FORMAT);

            // 如果需要，还可以设置时区
            // builder.timeZone(java.util.TimeZone.getTimeZone("Asia/Shanghai"));
        };
    }

}
