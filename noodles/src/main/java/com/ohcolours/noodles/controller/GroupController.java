package com.ohcolours.noodles.controller;

import com.ohcolours.noodles.entity.ImageGroup;
import com.ohcolours.noodles.service.GroupService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/group")
public class GroupController {

    @Autowired
    private GroupService groupService;

    @PostMapping("/createGroup")
    public ImageGroup createGroup(@RequestBody ImageGroup imageGroup) {
        return groupService.saveGroup(imageGroup);
    }

    @GetMapping("/getByName/{gName}")
    public ImageGroup getByName(@PathVariable String gName) {
        return groupService.getGroupByName(gName.replaceAll("_", " ").replaceAll("\\$","/"));
    }

    @GetMapping
    public List<ImageGroup> getAllGroups() {
        return groupService.getAllGroups();
    }

    @PostMapping("/{id}")
    public void deleteGroup(@PathVariable String id) {
        groupService.deleteGroup(id);
    }
}
