package com.ohcolours.noodles.entity;


import jakarta.persistence.*;
import lombok.Data;

import java.time.LocalDateTime;


@Entity
@Data
public class NoodlesSetting {


    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private String id;
    private String name;
    @Column(length = 5000)
    private String contents;
    private LocalDateTime createTime;

}
