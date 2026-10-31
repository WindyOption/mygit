package com.ohcolours.noodles.repository;

import com.ohcolours.noodles.entity.NoodlesSetting;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface NoodlesSettingRepository extends JpaRepository<NoodlesSetting,String> {

    Optional<NoodlesSetting> findNoodlesSettingByName(String name);
}
