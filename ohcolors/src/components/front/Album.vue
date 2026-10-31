<script setup lang="ts">

import { LazyImg, Waterfall } from 'vue-waterfall-plugin-next'
import 'vue-waterfall-plugin-next/dist/style.css'


const waterfallProp = {
  animationDuration: 1000,
  animationEffect: "fadeInUp",
  animationDelay: 300,
  animationCancel: false,
  list: [
    {
      src: "https://windyoption.github.io/ohcolor/public/img/1.jpg",
      bigSrc:"https://windyoption.github.io/ohcolor/public/img/1.jpg",
      title:'人物'
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/2.jpg",
      title:'写真'
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/3.jpg",
      title:'写实'
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/4.jpg",
      title:'写意'
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/5.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/6.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/7.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/8.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/9.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/10.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/11.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/12.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/13.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/14.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/15.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/16.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/17.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/18.jpg",
    },
    {
      src: "https://windyoption.github.io/ohcolor/public/img/19.jpg",
    },
  ],
  breakpoints: {
    1000000: {
      rowPerView: 8,
    },
    1500: {
      rowPerView: 6,
    },
    1200: {
      // when wrapper width < 1200
      rowPerView: 5,
    },
    800: {
      // when wrapper width < 800
      rowPerView: 2,
    },
    500: {
      // when wrapper width < 500
      rowPerView: 2,
    },
  }
}


</script>




<template>
  <div class="container">
    <Waterfall :list="waterfallProp.list" :breakpoints="waterfallProp.breakpoints"
      :animationEffect="waterfallProp.animationEffect" :animationDuration="waterfallProp.animationDuration"
      :animationDelay="waterfallProp.animationDelay" :animation-cancel="waterfallProp.animationCancel">
      <template #default="{ item, url }">
        <div class="card">
          <LazyImg :url="url" />
          <p class="text">{{ item.title }}</p>
        </div>
      </template>

    </Waterfall>
  </div>
</template>


<style scoped>
.container {
  display: flex;
  flex-wrap: wrap;
  /* 允许换行 */
  overflow-y: scroll;
  height: 95%;
  /* gap: 20px; */
  padding: 0 10px;
}
.text{
  font-size: 1em;
}

@media (min-width: 1024px) {
  .container {
    padding: 40px 8%;
    height: 90%;
  }
}

.card {
  padding: 0;
}
</style>
