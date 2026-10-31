package com.ohcolours.noodles.entity;


import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import lombok.Data;

import java.time.LocalDateTime;

@Entity
@Data
public class ImageData {


    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;
    private String originalFileName; // 上传时的原始文件名
    private String storedFileName; // 存储在服务器上的文件名（可能包含UUID以防重名）
    private String filePath; // 文件在服务器上的相对存储路径 (不含文件名)
    private String contentType; // 文件类型 (e.g., image/jpeg)
    private long size; // 文件大小 (kb)
    private String groupId;
    private LocalDateTime uploadTimestamp; // 上传时间
    private String description; // 图片描述 (可选)
    private String url;
    private Integer sorts;
    private String scaleImageUrl;
    private String storedCompressedFileName;

}
