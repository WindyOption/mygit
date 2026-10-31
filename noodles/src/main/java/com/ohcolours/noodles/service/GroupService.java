package com.ohcolours.noodles.service;

import com.alibaba.fastjson.JSONObject;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ohcolours.noodles.entity.ImageData;
import com.ohcolours.noodles.entity.ImageGroup;
import com.ohcolours.noodles.entity.NoodlesSetting;
import com.ohcolours.noodles.repository.GroupRepository;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.PathVariable;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class GroupService {

    @Autowired
    private GroupRepository groupRepository;

    @Autowired
    private ImageDataService imageDataService;

    @Autowired
    private SettingService settingService;

    public ImageGroup saveGroup(ImageGroup imageGroup) {
//        List<ImageGroup> all = groupRepository.findAll();
//        if(all.isEmpty()) {
//            imageGroup.setSorts(1);
//        }else{
//            List<ImageGroup> imageGroups = all.stream().filter(g -> g.getLabel().equals(imageGroup.getLabel())).toList();
//            if (imageGroups.isEmpty()) {
//                imageGroup.setSorts(all.size()+1);
//            }else{
//                int max = imageGroups.stream().mapToInt(ImageGroup::getSorts).max().getAsInt();
//                imageGroup.setSorts(max+1);
//                all.forEach(g -> {
//                    if(g.getSorts() > max) {
//                        g.setSorts(g.getSorts()+1);
//                        groupRepository.save(g);
//                    }
//                });
//            }
//        }
        if(!StringUtils.hasText(imageGroup.getId())) {
            imageGroup.setId(null);
        }else{
            imageGroup.setCreateTime(LocalDateTime.now());
        }
        return groupRepository.save(imageGroup);
    }

    public List<ImageGroup> getAllGroups() {
        NoodlesSetting setting = settingService.getByName("label");
        List<ImageGroup> groups = groupRepository.findAll(Sort.by(Sort.Direction.ASC, "sorts"));
        groups.forEach(group -> {
            List<ImageData> images=imageDataService.findByGroupId(group.getId());
            group.setImageUrl(images.isEmpty()?null:images.getFirst().getScaleImageUrl());
        });
        List<ImageGroup> sortLabel = new ArrayList<>();
        String[] label = JSONObject.parseObject(setting.getContents(),String[].class);
        for(String s : label) {
            sortLabel.addAll(groups.stream().filter(g -> g.getLabel().equals(s)).toList());
        }
        return sortLabel;
    }

    public ImageGroup getGroupByName(String name) {
        return groupRepository.findByName(name);
    }

    @Transactional
    public void deleteGroup(String id) {
        ImageGroup group = groupRepository.findById(id).orElse(null);
        if(group != null) {
            List<ImageGroup> all = groupRepository.findAll();
            if (!all.isEmpty()) {
                all.forEach(imageGroup -> {
                  if(imageGroup.getSorts()>group.getSorts()) {
                      imageGroup.setSorts(imageGroup.getSorts()-1);
                      groupRepository.save(imageGroup);
                  }
                });
            }
            List<ImageData> imageDatas = imageDataService.findByGroupId(group.getId());
            imageDatas.forEach(i->imageDataService.deleteImage(i.getId()));
            groupRepository.delete(group);
        }
    }

}
