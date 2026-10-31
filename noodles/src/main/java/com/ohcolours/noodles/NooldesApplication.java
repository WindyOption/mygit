package com.ohcolours.noodles;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.ComponentScan;

@SpringBootApplication
@ComponentScan({"com.ohcolours.noodles", "com.ohcolours.work"})
public class NooldesApplication {

	public static void main(String[] args) {
		SpringApplication.run(NooldesApplication.class, args);
	}

}
