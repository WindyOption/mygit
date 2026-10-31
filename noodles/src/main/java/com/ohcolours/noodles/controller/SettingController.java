package com.ohcolours.noodles.controller;

import com.ohcolours.noodles.entity.ImageGroup;
import com.ohcolours.noodles.entity.NoodlesSetting;
import com.ohcolours.noodles.service.GroupService;
import com.ohcolours.noodles.service.SettingService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

@RestController
@RequestMapping("/api/setting")
public class SettingController {

    @Autowired
    SettingService settingService;

    @PostMapping("/save")
    public NoodlesSetting save(@RequestBody NoodlesSetting setting) throws Exception {
        return settingService.saveSetting(setting);
    }

    @PostMapping("/saveHomePic")
    public NoodlesSetting saveHomePic(@RequestParam("file") MultipartFile file) throws Exception {
        return settingService.saveHomePic(file);
    }


    @GetMapping("/{name}")
    public NoodlesSetting getByName(@PathVariable String name) {
        return settingService.getByName(name);
    }


    @GetMapping
    public List<NoodlesSetting> getAllSetting() {
        return settingService.getAllSetting();
    }

    @PostMapping("/{name}")
    public void deleteGroup(@PathVariable String name) {
        settingService.deleteSetting(name);
    }
}
