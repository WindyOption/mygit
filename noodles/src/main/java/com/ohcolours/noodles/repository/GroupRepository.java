package com.ohcolours.noodles.repository;

import com.ohcolours.noodles.entity.ImageGroup;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface GroupRepository extends JpaRepository<ImageGroup,String> {

    List<ImageGroup> findByLabel(String label);

    ImageGroup findByName(String name);
}
