<template>
  <div>
    <el-upload class="upload-demo" :http-request="handleImageUpload" :show-file-list=false>
      <el-button type="primary">点击上传</el-button>
    </el-upload>
      <el-image :src="image" style="width: 100%;height: calc(100vh - 200px)" fit="contain"></el-image>

  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { getSetting, saveHomePic } from '@/services/api'; // 导入 API 函数

const image = ref(null);
const fetchImages = async (): Promise<void> => { // <-- 明确函数是 async 且返回 void
  getSetting("HomePic").then((data: any) => {
    let imgUrl = JSON.parse(data.contents).url
    image.value = imgUrl
  })
};

const handleImageUpload = (options: any) => {
  console.info(options)
  saveHomePic(options.file).then(() => {
    fetchImages()
  })
}
onMounted(() => {
  fetchImages()
})

</script>

<style scoped>
.upload-demo {
  margin: 20px;
}
</style>