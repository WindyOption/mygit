package com.ohcolours.noodles.service;

import com.ohcolours.noodles.entity.ImageData;
import com.ohcolours.noodles.repository.ImageDataRepository;
import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import javax.imageio.ImageIO;
import javax.imageio.ImageWriteParam;
import javax.imageio.ImageWriter;
import javax.imageio.stream.ImageOutputStream;
import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.*;

@Service
@Slf4j
public class ImageDataService {

    @Autowired
    private ImageDataRepository imageDataRepository;

    @Value("${image.storage.directory:}") // 图片文件存储目录
    private String storageDirectoryPath;

    public Path rootLocation ;

    @Value("${image.host}")
    private String host;

    @PostConstruct
    public void init() {
        try {
            rootLocation = Paths.get(storageDirectoryPath);
            if (!Files.exists(rootLocation)) {
                Files.createDirectories(rootLocation);
                System.out.println("Created image storage directory: " + rootLocation);
            }
        } catch (IOException e) {
            System.err.println("Could not initialize storage location: " + storageDirectoryPath);
            throw new RuntimeException("Could not initialize storage", e);
        }
    }

    public ImageData uploadImage(MultipartFile file,String groupId)  throws IOException {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Cannot upload empty file.");
        }

        String originalFilename = StringUtils.cleanPath(Objects.requireNonNull(file.getOriginalFilename())); // 清理文件名，防止路径遍历攻击
        if (originalFilename.contains("..")) {
            throw new IllegalArgumentException("Filename contains invalid path sequence: " + originalFilename);
        }
        // 生成唯一文件名，防止覆盖
        String fileExtension = "";
        int lastDotIndex = originalFilename.lastIndexOf('.');
        if (lastDotIndex > 0) {
            fileExtension = originalFilename.substring(lastDotIndex);
        }
        String baseUUID = UUID.randomUUID().toString();

        String storedFileName = baseUUID + fileExtension;

        Path destinationFile = this.rootLocation.resolve(Paths.get(storedFileName)).normalize().toAbsolutePath();

        // 确保目标路径在根存储路径下
        if (!destinationFile.getParent().equals(this.rootLocation.toAbsolutePath())) {
            throw new IllegalArgumentException("Cannot store file outside current directory.");
        }

        // 保存文件到磁盘
        try (InputStream inputStream = file.getInputStream()) {
            Files.copy(inputStream, destinationFile, StandardCopyOption.REPLACE_EXISTING);
        }

        String storedCompressedFileName = null;
        try {
            // 使用原始文件的输入流来创建压缩版本，避免重新打开文件
            try (InputStream originalInputStreamForCompression = file.getInputStream()) {
                storedCompressedFileName = compressAndSaveImage(originalInputStreamForCompression, baseUUID, file.getContentType());
            }
        } catch (IOException e) {
            System.err.println("Could not create or save compressed image for " + originalFilename + ": " + e.getMessage());
            // 即使压缩失败，我们仍然保存原始图片的信息，只是压缩文件名为空
        }
        List<ImageData> group =  imageDataRepository.findByGroupId(groupId);
        ImageData imageData = new ImageData();
        imageData.setGroupId(groupId);
        imageData.setOriginalFileName(originalFilename);
        imageData.setStoredFileName(storedFileName);
        imageData.setFilePath(this.rootLocation.toString());
        imageData.setSorts(group.isEmpty()?1: group.size()+1);
        imageData.setUploadTimestamp(LocalDateTime.now());
        imageData.setSize(file.getSize()/1024);
        imageData.setStoredCompressedFileName(storedCompressedFileName);
        imageData.setUrl(host+"api/images/view/"+storedFileName);
        imageData.setScaleImageUrl(host+"api/images/view/"+storedCompressedFileName);
        return imageDataRepository.save(imageData);
    }


    public List<ImageData> findByGroupId(String groupId) {
        return imageDataRepository.findByGroupId(groupId);
    }

    public Optional<ImageData> findById(String id){
        return imageDataRepository.findById(id);
    }

    public ImageData updateImagedata(String id, ImageData updateDTO){
        // 1. 查找现有的元数据
        Optional<ImageData> existingImageDataOpt = imageDataRepository.findById(id);
        if (existingImageDataOpt.isEmpty()) {
            throw new NoSuchElementException("Image metadata not found with ID: " + id);
        }
        ImageData existingMetadata = existingImageDataOpt.get();

        // 2. 应用DTO中的更改 (PATCH语义：只更新DTO中明确提供的字段)
        boolean changed = false; // 标记是否有实际的更改发生

        // 检查并更新描述字段
        if (updateDTO.getSorts() != null) {
            // 只有当DTO中的description不为null，并且与现有description不同时，才进行更新
            if (!updateDTO.getSorts().equals(existingMetadata.getSorts())) {
                existingMetadata.setSorts(updateDTO.getSorts());
                changed = true;
            }
        }

        if (changed) {
            return imageDataRepository.save(existingMetadata);
        } else {
            return existingMetadata;
        }
    }

    public Optional<Resource> loadImageAsResource(String fileName){
        try{
            Path filePath = this.rootLocation.resolve(Paths.get(fileName)).normalize().toAbsolutePath();
            Resource resource = new UrlResource(filePath.toUri());
            return Optional.of(resource);
        }catch (Exception e){
            return Optional.empty();
        }
    }

    public boolean deleteImage(String id){
        Optional<ImageData> imageDataOptional = imageDataRepository.findById(id);
        if(imageDataOptional.isPresent()) {
            try{
                ImageData imageData = imageDataOptional.get();
                boolean deleteFile = Files.deleteIfExists(this.rootLocation.resolve(imageData.getStoredFileName()).normalize());
                boolean deleteScaleFile = Files.deleteIfExists(this.rootLocation.resolve(imageData.getStoredCompressedFileName()).normalize());
                if(!(deleteFile&&deleteScaleFile)){
                    return false;
                }
                imageDataRepository.delete(imageData);
                return true;
            }catch (Exception e){
                log.info(e.getMessage());
                return false;
            }
        }else{
            return false;
        }
    }

    private String compressAndSaveImage(InputStream inputStream, String baseUUID, String originalContentType) throws IOException {
        // 规范化压缩格式为小写
        String targetFormat = "jpg";
        String compressedFileName = baseUUID + "_compressed." + targetFormat;
        Path compressedFileDest = this.rootLocation.resolve(compressedFileName);

        BufferedImage originalImage = ImageIO.read(inputStream);
        if (originalImage == null) {
            throw new IOException("Could not read image from input stream. Unsupported image format or corrupt file.");
        }

        // 对于一些类型（如GIF），直接转换为RGB可能导致动画丢失。
        // 如果目标格式是jpg，确保图像是RGB类型，因为JPEG不支持alpha通道。
        BufferedImage imageToCompress;
        if (targetFormat.equals("jpg") || targetFormat.equals("jpeg")) {
            if (originalImage.getType() == BufferedImage.TYPE_CUSTOM || originalImage.getTransparency() != BufferedImage.OPAQUE) {
                // 创建一个不带alpha通道的新图像
                imageToCompress = new BufferedImage(originalImage.getWidth(), originalImage.getHeight(), BufferedImage.TYPE_INT_RGB);
                imageToCompress.createGraphics().drawImage(originalImage, 0, 0, java.awt.Color.WHITE, null); // 用白色背景填充透明区域
            } else {
                imageToCompress = originalImage;
            }
        } else {
            imageToCompress = originalImage; // 对于PNG等其他格式，保持原样（或根据需要处理）
        }


        Iterator<ImageWriter> writers = ImageIO.getImageWritersByFormatName(targetFormat);
        if (!writers.hasNext()) {
            throw new IOException("No writers found for format: " + targetFormat);
        }
        ImageWriter writer = writers.next();

        try (OutputStream os = Files.newOutputStream(compressedFileDest);
             ImageOutputStream ios = ImageIO.createImageOutputStream(os)) {
            writer.setOutput(ios);

            ImageWriteParam param = writer.getDefaultWriteParam();
            if (param.canWriteCompressed() && (targetFormat.equals("jpg") || targetFormat.equals("jpeg"))) {
                param.setCompressionMode(ImageWriteParam.MODE_EXPLICIT);
                param.setCompressionQuality(0.4f); // 0.0 (高压缩) to 1.0 (高质量)
            }

            writer.write(null, new javax.imageio.IIOImage(imageToCompress, null, null), param);
        } finally {
            writer.dispose();
        }
        return compressedFileName;
    }

}
