<template>
    <el-scrollbar class="aside">
        <div style="width: 100%;">
            <el-image class="image" :src="images && images.length > 0 ? images[0].url : ''" fit="contain" lazy />
            <p class="groupName">{{ groupName }}</p>
            <p class="label">{{ labelName }}</p>
        </div>
        <div class="group-item">
            <el-image class="image-item" v-for="(image, index) in images" :key="index" @click="openMask(index)"
                :src="image.scaleImageUrl" fit="contain" lazy>
            </el-image>
        </div>
    </el-scrollbar>
    <el-image-viewer v-if="maskVisible" :url-list="imageUrlList" :initial-index="picIndex" :hide-on-click-modal=true
        @close="maskVisible = false" />
    <div id="floatingButton" @click="goBack()"></div>

</template>

<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router';
import { ref, onMounted } from 'vue';
import { getImages, getGroupByName } from '@/services/api'; // 导入 API 函数

const maskVisible = ref(false);
const imageUrlList = ref([]);
const picIndex = ref(0);
const route = useRoute();
const router = useRouter();

const groupName = ref<string | undefined>('');
const labelName = ref<string | undefined>('');
const images = ref<[]>([]);
function openMask(index: number) {
    maskVisible.value = true
    picIndex.value = index
}

function goBack() {
    const referrer = document.referrer; // 获取来源页面的 URL
    const currentDomain = window.location.hostname; // 获取当前页面的域名
    try {
        const referrerDomain = new URL(referrer).hostname;
        if (referrerDomain !== currentDomain) {
            // 如果来源域名不是当前网站，跳转到指定路由
            router.go(-1);
            return
        }
    } catch (e) {
    }
    router.push('/work');
}

const fetchGroup = (gName: string) => {
    gName = gName.replaceAll(' ', '_').replaceAll("/", "$")
    getGroupByName(gName).then((data) => {
        labelName.value = data.label
        getImages(data.id).then((imageData) => {
            images.value = imageData
            imageUrlList.value = imageData.map((image: any) => image.url);
        })
    })
}

onMounted(() => {
    groupName.value = route.params.name as string;
    fetchGroup(groupName.value)
});

</script>

<style>
.aside {
    width: 100%;
}
.image {
    width: 80%;
    height: calc(100vh - 200px);
}

.groupName {
    /* font-family: "EB Garamond", serif; */
    font-family: 'gf_Work_Sans ,sans-serif';
    font-size: 2.5rem;
    margin: 10px 0;
    width: 100%;
}

.label {
    /* font-family: "EB Garamond", serif; */
    font-family: 'gf_Work_Sans ,sans-serif';
    font-weight: 900;
}

.group-item {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-start;
}

.image-item {
    flex-direction: column;
    align-items: center;
    width: 18%;
    aspect-ratio: 1 / 1;
}

#floatingButton {
    position: fixed;
    bottom: 200px;
    right: 200px;
    z-index: 1000;
    width: 50px;
    /* 按钮的宽度 */
    height: 50px;
    /* 按钮的高度 */
    background-color: #b4b4b4;
    /* 按钮的背景颜色 */
    border-radius: 50%;
    /* 圆形效果 */
    display: flex;
    justify-content: center;
    align-items: center;
    cursor: pointer;
    box-shadow: 0 4px 8px rgba(0, 0, 0, 0.2);
    /* 添加阴影 */
    transition: background-color 0.3s ease, box-shadow 0.3s ease;
    /* 平滑过渡效果 */
}

#floatingButton:hover {
    background-color: #90c0f3;
    box-shadow: 0 6px 12px rgba(0, 0, 0, 0.3);
    /* 鼠标悬停时的阴影效果 */
}

#floatingButton::before {
    content: "←";
    /* 返回箭头图案 */
    font-size: 24px;
    /* 图案大小 */
    color: white;
    /* 图案颜色 */
}

@media (max-width: 900px) {
    .image {
        width: 100%;
        height: calc(100vh - 180px);
    }

    .groupName {
        font-size: 30px;
    }

    .image-item {
        width: 47%;
    }
    #floatingButton {
        bottom: 20px;
        right: 20px;
    }
}
</style>