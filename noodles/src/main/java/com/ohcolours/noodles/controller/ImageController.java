package com.ohcolours.noodles.controller;

import com.ohcolours.noodles.entity.ImageData;
import com.ohcolours.noodles.entity.ImageGroup;
import com.ohcolours.noodles.service.GroupService;
import com.ohcolours.noodles.service.ImageDataService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.core.io.Resource;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/images") // API 的基础路径
public class ImageController {

    @Autowired
    private ImageDataService imageDataService;

    @Autowired
    private GroupService groupService;

    // 上传图片接口
    @PostMapping("/upload")
    public ResponseEntity<ImageData> uploadImage(
            @RequestParam("file") MultipartFile file, // "file" 是表单中文件字段的名称
            @RequestParam(value = "groupId", required = true) String groupId) { // "description" 是可选的描述字段
        try {
            ImageData savedMetadata = imageDataService.uploadImage(file, groupId);
            return ResponseEntity.status(HttpStatus.CREATED).body(savedMetadata);
        } catch (IOException e) {
            System.err.println("Upload failed: " + e.getMessage());
            // 对于客户端，返回更通用的错误信息
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Could not upload the image: " + e.getMessage(), e);
        } catch (IllegalArgumentException e) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Invalid request: " + e.getMessage(), e);
        }
    }

    // 获取所有图片元数据列表
    @GetMapping("/group/{gid}")
    public ResponseEntity<List<ImageData>> listAllImages(@PathVariable String gid) {
        List<ImageData> metadataList = imageDataService.findByGroupId(gid);
        metadataList.sort(Comparator.comparingInt(ImageData::getSorts));
        return ResponseEntity.ok(metadataList);
    }

    // 根据 ID 获取单个图片元数据
    @GetMapping("/{id}")
    public ResponseEntity<ImageData> getImageMetadata(@PathVariable String id) {
        Optional<ImageData> imageData =imageDataService.findById(id);
        if (imageData.isPresent()) {
            return ResponseEntity.ok(imageData.get());
        } else {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image metadata not found with ID: " + id);
        }
    }

    // 根据 ID 获取单个图片元数据
    @PatchMapping("/{id}")
    public ResponseEntity<ImageData> patchImageMetadata(@PathVariable String id,@RequestBody ImageData imageMetadata) {
        ImageData metadata = imageDataService.updateImagedata(id,imageMetadata);
        if (metadata!=null) {
            return ResponseEntity.ok(metadata);
        } else {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image metadata not found with ID: " + id);
        }
    }

    // 根据 ID 删除图片
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteImage(@PathVariable String id) {
        boolean deleted = imageDataService.deleteImage(id);
        if (deleted) {
            return ResponseEntity.noContent().build(); // HTTP 204 No Content 表示成功删除
        } else {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image not found with ID: " + id);
        }
    }

    // 根据 *存储的文件名* 查看/下载图片文件内容
    @GetMapping("/view/{filename:.+}") // :.+ 允许文件名包含点号
    public ResponseEntity<Resource> serveFile(@PathVariable String filename) {
        Optional<Resource> fileResourceOptional = imageDataService.loadImageAsResource(filename);

        if (fileResourceOptional.isPresent()) {
            Resource fileResource = fileResourceOptional.get();
            // 尝试从元数据获取 Content-Type，如果获取不到则让浏览器自行判断
            // 注意：这里需要通过 filename 反查元数据来获取 ContentType，目前的 Service 没有直接提供此方法
            // 我们可以简单地让 Spring 尝试猜测，或者改进 Service
            String contentType = null;
            try {
                contentType = Files.probeContentType(fileResource.getFile().toPath());
            } catch (IOException e) {
                System.err.println("Could not determine file type for: " + filename);
            }
            if(contentType == null) {
                contentType = "application/octet-stream"; // 默认类型
            }

            return ResponseEntity.ok()
                    .contentType(MediaType.parseMediaType(contentType))
                    // 可以添加 Header 让浏览器直接显示而不是下载:
                    // .header(HttpHeaders.CONTENT_DISPOSITION, "inline; filename=\"" + fileResource.getFilename() + "\"")
                    // 或者让浏览器下载:
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileResource.getFilename() + "\"")
                    .body(fileResource);
        } else {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Image file not found: " + filename);
        }
    }
}