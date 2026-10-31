package com.ohcolours.noodles.repository;

import com.ohcolours.noodles.entity.ImageData;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;


@Repository
public interface ImageDataRepository extends JpaRepository<ImageData,String> {

    List<ImageData> findByGroupId(String groupId);
}
