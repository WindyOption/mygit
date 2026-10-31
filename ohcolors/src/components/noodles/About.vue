<template>
  <div class="main">
    <el-scrollbar>
      <div v-for="data in dataList" style="height: 100%;width: 100%;">
        <h2 style="text-align: left">{{ data.title }}</h2>
        <div v-html="data.content" class="textContainer"></div>
      </div>
      <div style="text-align: left;">
        <br/>
        <a href="https://www.instagram.com/c2c_lab/">
          <img src="@/assets/ins.svg" style="width:35px;">
        </a>
        &nbsp;&nbsp;
        <a href="https://www.xiaohongshu.com/user/profile/5b4887fef7e8b97f2df1da91?xsec_token=YBaOc9o34yUYujDmTLBwnms3a2qcoAOX_wgb041HBi21o=&xsec_source=app_share&xhsshare=CopyLink&appuid=5b4887fef7e8b97f2df1da91&apptime=1749832950&&share_id=506f82bc6e114ce38f5bfdbd6398bb01">
          <img src="@/assets/xhs.svg" style="width:45px;">
        </a>
      </div>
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
    </el-scrollbar>
  </div>

</template>
<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { getSetting } from '@/services/api'; // 导入 API 函数
const dataList = ref([]);



onMounted(() => {
  getSetting('about').then((res: any) => {
    let arr = JSON.parse(res.contents)
    arr.forEach((item: any) => {
      item.content = item.content.replaceAll(' ', '&nbsp;');
      // item.content = item.content.replaceAll(/(&nbsp;*&nbsp;)/g,
      //   '<span class="no-break-span">&nbsp;$1&nbsp;</span>');
      item.content = item.content.replaceAll('\n', '<br/>');
      item.content = item.content.replaceAll(/#+(.*?)#+/g, (match, p1) => {
        // 计算井号的数量
        const hashCount = (match.match(/#/g) || []).length;
        // 根据井号的数量设置字体大小
        const fontSize = `${16 + (hashCount - 1) * 2}px`;
        return `<strong style="font-size: ${fontSize}">${p1}</strong>`;
      });
      item.content = item.content.replaceAll(/#+(.*?)#+/g, (match, p1) => {
        // 替换为加粗的文本
        return `<strong>${p1}</strong>`;
      });
    })
    dataList.value = arr;
    // console.log(dataList.value)
  })
})

</script>


<style scoped>
.main {
  height: calc(100vh - 160px);
  overflow-y: hidden;
  top: 60px;
  background-color: #fefefe;
  width: 80%;
  margin-left: 10%;
}

.textContainer {
  text-align: left;
  padding: 1rem;
  word-wrap: break-word;
  word-break: keep-all;
  /* word-break: break-word; */
  white-space: pre-wrap;

  white-space: pre-wrap;
  /* 确保没有强制单词内部换行的 CSS */
  word-break: keep-all;
  /* 防止中文和拉丁字母单词内部换行 */

}

.footer-logo {
  width: 16px;
}

footer {
  /* 页脚样式 */
  color: white;
  padding: 20px;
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
  color: #afafaf;
}

.footer-link:visited {
  color: #afafaf;
  /* 保持与 a{} 相同的颜色 */
}

@media (max-width: 900px) {
  .main {
    width: 100%;
    margin-left: 0;
    height: calc(100vh - 80px);
  }

  .textContainer {
    padding: 0;
  }
  footer{
    font-size: 10px;
    position: unset;
    text-align: left;
    width: auto;
  }

}
</style>
