<template>
  <el-scrollbar>
    <div class="main">
      <el-image class="image-item" :src="currentImage" fit="cover" lazy />
      <div v-if="currentComponent">
        <component :is="markRaw(artists)" />
        <component :is="markRaw(About)" />
      </div>
      <div v-if="!currentComponent">
        <footer>
        <a class="footer-link" target="_blank">版权所有:本网站所展示作品均为本工作室后期修图案例,原始图片版权归原摄影师或原版权所有人所有.后期修图:c2c Lab.如有侵权请联系删除.</a>
        <br>
        <img src="https://beian.mps.gov.cn/img/logo01.dd7ff50e.png" class="footer-logo">
        <!-- <img src="@/assets/xhs.svg"> -->
        <a class="footer-link" href="https://beian.mps.gov.cn/#/query/webSearch?code=11010502057012" rel="noreferrer"
          target="_blank">京公网安备11010502057012号</a>
        <a class="footer-link" href="https://beian.miit.gov.cn/#/Integrated/index"
          target="_blank">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;京ICP备2025128810号-1</a>
      </footer>
      </div>
    </div>
  </el-scrollbar>
</template>
<script setup lang="ts">
import { onMounted, onUnmounted, ref, markRaw } from 'vue';
import { getSetting } from '@/services/api'; // 导入 API 函数
import artists from './Artists.vue'
import About from './About.vue';
const currentImage = ref(''); // 默认显示横屏图片
const currentComponent = ref(false);

function isMobileStrict() {
  // const userAgent = navigator.userAgent || navigator.vendor || window.opera;
  // const isMobileUA = /(android|bb\d+|meego).+mobile|avantgo|bada\/|blackberry|blazer|compal|elaine|fennec|hiptop|iemobile|ip(hone|od)|iris|kindle|lge |maemo|midp|mmp|mobile.+firefox|netfront|opera m(ob|in)i|palm( os)?|phone|p(ixi|rim)|plucker|pocket|psp|series(4|6)0|symbian|treo|up\.(browser|link)|vodafone|wap|windows ce|xda|xiino/i.test(userAgent) || /1207|6310|6590|3gso|4thp|50[1-6]i|770s|802s|a wa|abac|ac(er|er8|oo|g500|hc(50|1)|me)|ai(ko|rf)|al(av|ca|co)|amoi|an(ex|ny|yw)|aptu|ar(ch|go)|as(te|us)|attw|au(di|m0|r |s )|avan|be(ck|nd)|bi(lo|rg)|box|hi(pt|ta)|kp(go|to)|le(no|xi)|lg( g500|g700|g800|g900|hcl|me|nd|ro|ss|th|ts|ve|zw)|mi(o8|oa|ts)|mmef|mo(01|02|bi|de|ad)|mt(50|p1|v )|owg1|si(mox|na)|tcl|tdg |tel(i|m)|tim |t-mo|utld|vg(bm|eb|hp|hv|lk|sp|st|te|wi|wm)|zl(at|th)|zu(ul)/i.test(userAgent.substr(0, 4));

  // // 辅助判断：如果 User Agent 不是典型的移动设备，但视口宽度很小，也认为是移动设备
  // // 注意：这个阈值可以根据你的应用和目标设备进行调整
  // const isSmallScreen = window.innerWidth <= 768; // 常用手机和平板临界点

  if (window.innerWidth < window.innerHeight) {
    currentComponent.value = true
  } else {
    currentComponent.value = false
  }
}



const updateImage = () => {
  getSetting("HomePic").then((data: any) => {
    let imgUrl = JSON.parse(data.contents).url
    currentImage.value = imgUrl
  })
};

onUnmounted(() => {
  updateImage(); // 初始化图片
});

onMounted(() => {
  isMobileStrict();
  updateImage();
});

</script>

<style scoped>
.main {
  height: calc(100vh - 80px);
  overflow-y: hidden;
  padding: 0 important!;
  top: 60px;
  background-color: #fefefe;
}
.image-item {
  /* width: 100vw; */
  /* height: auto; */
  height: 100%;
  width: 100%;
}
@media (max-width: 900px) {
  .main {
    height: 101%;
  }
  /* .image-item {
    width: 100%;
  } */

}

.footer-logo {
  width: 16px;
}

footer {
  /* 页脚样式 */
  color: white;
  padding: 15px;
  text-align: left;
  font-size: 14px;

  width: 100vw;
  text-align: center;
  position: fixed;
  bottom: 0px;
  left: 0px;
  width: 100vw;
  z-index: 1000;
}

.footer-link {
  color: #141414;
}

.footer-link:visited {
  color: #141414;
  /* 保持与 a{} 相同的颜色 */
}

</style>
