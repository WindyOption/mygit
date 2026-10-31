//package com.ohcolours.nooldes.utils;
//
//import org.springframework.context.annotation.Configuration;
//import org.springframework.web.servlet.config.annotation.CorsRegistry;
//import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
//
//@Configuration
//public class WebConfig implements WebMvcConfigurer {
//
//    @Override
//    public void addCorsMappings(CorsRegistry registry) {
//        registry.addMapping("/api/**") // 对 /api 下的所有路径启用 CORS
//                .allowedOrigins("http://localhost:5173") // 允许的前端源
//                .allowedMethods("GET", "POST", "PUT", "DELETE", "OPTIONS") // 允许的 HTTP 方法
//                .allowedHeaders("*") // 允许所有请求头
//                .allowCredentials(true); // 如果需要发送 cookie 或认证信息
//    }
//}
