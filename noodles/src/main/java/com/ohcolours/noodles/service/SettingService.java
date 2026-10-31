package com.ohcolours.noodles.service;

import com.alibaba.fastjson.JSONObject;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ohcolours.noodles.entity.NoodlesSetting;
import com.ohcolours.noodles.repository.GroupRepository;
import com.ohcolours.noodles.repository.NoodlesSettingRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Service
public class SettingService {

    @Autowired
    private NoodlesSettingRepository noodlesSettingRepository;

    @Autowired
    private GroupRepository groupRepository;

    @Autowired
    private ImageDataService imageDataService;

    @Value("${image.host}")
    private String host;

    public NoodlesSetting saveSetting(NoodlesSetting setting) throws Exception {
        Optional<NoodlesSetting> p = noodlesSettingRepository.findNoodlesSettingByName(setting.getName());
        if(p.isPresent()) {
            NoodlesSetting existingSetting = p.get();
            if(StringUtils.hasText(existingSetting.getContents())){
                String[] contents = JSONObject.parseObject(existingSetting.getContents(),String[].class);
                String[] newContents =JSONObject.parseObject(setting.getContents(), String[].class);
                if(newContents.length < contents.length){
                    for(int i=0;i<contents.length;i++){
                        if(i== newContents.length || !newContents[i].equals(contents[i])){
                            if(!groupRepository.findByLabel(contents[i]).isEmpty()){
                                throw new Exception("delete failed");
                            }else{
                                break;
                            }
                        }
                    }
                }
            }
            p.get().setContents(setting.getContents());
            setting = p.get();
        }
        if(!StringUtils.hasText(setting.getId())) {
            setting.setId(null);
        }else{
            setting.setCreateTime(LocalDateTime.now());
        }
        return noodlesSettingRepository.save(setting);
    }

    public List<NoodlesSetting> getAllSetting() {
        return noodlesSettingRepository.findAll();
    }

    public NoodlesSetting getByName(String name) {
        return noodlesSettingRepository.findNoodlesSettingByName(name).orElse(null);
    }


    @Transactional
    public void deleteSetting(String name) {
        noodlesSettingRepository.findNoodlesSettingByName(name).ifPresent(label -> noodlesSettingRepository.delete(label));
    }

    public NoodlesSetting saveHomePic(MultipartFile file) throws IOException {
        if (file.isEmpty()) {
            throw new IllegalArgumentException("Cannot upload empty file.");
        }
        String fileExtension = "";
        String originalFilename = StringUtils.cleanPath(Objects.requireNonNull(file.getOriginalFilename())); // 清理文件名，防止路径遍历攻击
        int lastDotIndex = originalFilename.lastIndexOf('.');
        if (lastDotIndex > 0) {
            fileExtension = originalFilename.substring(lastDotIndex);
        }
        String baseUUID = UUID.randomUUID().toString();
        String storedFileName = baseUUID + fileExtension;

        Path destinationFile = imageDataService.rootLocation.resolve(Paths.get(storedFileName)).normalize().toAbsolutePath();

        // 确保目标路径在根存储路径下
        if (!destinationFile.getParent().equals(imageDataService.rootLocation.toAbsolutePath())) {
            throw new IllegalArgumentException("Cannot store file outside current directory.");
        }

        // 保存文件到磁盘
        try (InputStream inputStream = file.getInputStream()) {
            Files.copy(inputStream, destinationFile, StandardCopyOption.REPLACE_EXISTING);
        }
        Optional<NoodlesSetting> p = noodlesSettingRepository.findNoodlesSettingByName("HomePic");
        NoodlesSetting setting;
        if(p.isPresent()){
            setting = p.get();
            JSONObject object = JSONObject.parseObject(setting.getContents());
            object.getString("fileName");

        }else{
            setting = new NoodlesSetting();
            setting.setName("HomePic");
        }
        JSONObject contents = new JSONObject().fluentPut("url", host+"api/images/view/"+storedFileName)
                .fluentPut("fileName", storedFileName);
        setting.setContents(contents.toJSONString());
        return noodlesSettingRepository.save(setting);
    }

}
