<template>
  <div class="container" v-loading="loading">
    <Waterfall
      ref="waterfall"
      :list="images"
      :row-key="options.rowKey"
      :gutter="options.gutter"
      :has-around-gutter="options.hasAroundGutter"
      :width="options.width"
      :breakpoints="options.breakpoints"
      :img-selector="options.imgSelector"
      :background-color="options.backgroundColor"
      :animation-effect="options.animationEffect"
      :animation-duration="options.animationDuration"
      :animation-delay="options.animationDelay"
      :animation-cancel="options.animationCancel"
      :lazyload="options.lazyload"
      :load-props="options.loadProps"
      :cross-origin="options.crossOrigin"
      :align="options.align"
      @afterRender="afterRender">
      <template #item="{ item, index }">
        <div class="card">
          <LazyImg :url="item.scaleImageUrl" @click="openMask(index)" />
          <!-- <p class="text">这是具体内容</p> -->
        </div>
      </template>
    </Waterfall>
  </div>
  <el-image-viewer v-if="mask.previewVisible" :url-list="imageUrlList" :initial-index="mask.picInd"
    :hide-on-click-modal=true @close="mask.previewVisible = false" />
</template>
<script setup lang="ts">

import { LazyImg, Waterfall } from 'vue-waterfall-plugin-next'
import 'vue-waterfall-plugin-next/dist/style.css'

import { ref,reactive, onMounted, computed } from 'vue'

import { getImages } from '@/services/api'; // 导入 API 函数
import type { Image } from '@/types'; // <-- 导入类型定义
import errorImg from '@/assets/error.png'
import loadingImg from '@/assets/loading.png'

const images = ref<Image[]>([]);
// 获取图片列表函数
const loading = ref(true)
const imageUrlList = computed(() => {
  return images.value.map(image => image.url);
});

const options = reactive({
  // 唯一key值
  rowKey: 'id',
  // 卡片之间的间隙
  gutter: 100,
  // 是否有周围的gutter
  hasAroundGutter: true,
  // 卡片在PC上的宽度
  width: 200,
  // 自定义行显示个数，主要用于对移动端的适配
  breakpoints: {
    12000: {
      // 当屏幕宽度小于等于1200
      rowPerView: 2
    },
    800: {
      // 当屏幕宽度小于等于800
      rowPerView: 3,
    },
    500: {
      // 当屏幕宽度小于等于500
      rowPerView: 2,
    },
  },
  // 动画效果
  animationEffect: 'animate__fadeInUp',
  // 动画时间
  animationDuration: 1000,
  // 动画延迟
  animationDelay: 300,
  animationCancel: false,
  // 背景色
  backgroundColor: '#2C2E3A',
  // imgSelector
  imgSelector: 'src.original',
  crossOrigin: true,
  // 加载配置
  loadProps: {
    loadingImg,
    errorImg,
    // ratioCalculator: (width: number, height: number) => {
    //   // 我设置了最小宽高比
    //   const minRatio = 4 / 5
    //   const maxRatio = 5 / 4
    //   return Math.random() > 0.5 ? minRatio : maxRatio
    // },
  },
  // 是否懒加载
  lazyload: true,
  align: 'center',
})

const fetchImages = async (): Promise<void> => { // <-- 明确函数是 async 且返回 void
  try {
    // images.value = await getImages(); // getImages 已经明确返回 Promise<Image[]>
    const fetchedData = await getImages();
    images.value = fetchedData;
    console.log('数据赋值给 images.value 后:', images.value); // <-- 添加这行日志

  } catch (err: any) { // <-- 可以捕获 any 类型的错误，或者更具体的 Error 类型
    console.error('获取图片列表失败:', err);
  } finally {
  }
};

const mask = ref({
  previewVisible: false,
  thumbnail: '',
  picInd: 0
})
function openMask(index: number) {
  mask.value.previewVisible = true
  mask.value.picInd = index
}
function afterRender() {
  loading.value = false
  console.log('计算完成')
}

onMounted(() => {
  fetchImages();
});
</script>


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

:v-deep .el-image-viewer__mask {
  background-color: rgba(250, 250, 250, 0.9)
}


.waterfall-list {
  background: none;
}

/* 
.lazy__img[lazy=loading] {
  padding: 5em 0;
  width: 48px;
}

.lazy__img[lazy=loaded] {
  width: 100%;
  background: none;
}

.lazy__img[lazy=error] {
  padding: 5em 0;
  width: 48px;
} */
::v-deep .lazy__img{
  transition: transform 1s ease;
  border-radius: 10px;
}
::v-deep .lazy__img:hover{
  transform: scale(1.3) rotate(3deg);
}
::v-deep .waterfall-item {
  border-radius: 10px;
  /* <-- 这里设置了圆角 */
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
  /* 假设你添加了阴影 */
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

/* .img{
    width: 20%;
    object-fit: scale-down;
    height: auto; 
} */
</style>
np