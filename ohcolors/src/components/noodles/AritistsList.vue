<template>
    <el-scrollbar class="sidebar" v-if="scroll">
        <div class="body-container">
            <div v-for="(column, colIndex) in columns" :key="colIndex" style="flex: 1;">
                <el-descriptions :column='1' v-for="group in column" :key="group.id">
                    <el-descriptions-item v-if="group.name">
                        <div class="group-item" @click="viewDetail(group.name)">{{ group.name }}</div>
                    </el-descriptions-item>
                    <el-descriptions-item v-else><b class="group-header">{{ group }}</b></el-descriptions-item>
                </el-descriptions>
            </div>
        </div>
    </el-scrollbar>
    <div v-else class="body-container">
        <div v-for="(column, colIndex) in columns" :key="colIndex" style="flex: 1;">
            <el-descriptions :column='1' v-for="group in column" :key="group.id">
                <el-descriptions-item v-if="group.name">
                    <div class="group-item" @click="viewDetail(group.name)">{{ group.name }}</div>
                </el-descriptions-item>
                <el-descriptions-item v-else><b class="group-header">{{ group }}</b></el-descriptions-item>
            </el-descriptions>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed, nextTick, reactive } from 'vue';
import { getGroup, deleteGroup, createGroup, getImages, deleteImage, updateImage } from '@/services/api'; // 导入 API 函数
import { useRouter, useRoute } from 'vue-router';
const router = useRouter();
const dataList = ref();
const currentWidth = ref<number>(window.innerWidth);
const scroll = ref(true);
const route = useRoute(); // 获取当前路由对象

const viewDetail = (groupName: string) => {
    router.push({ name: `group`, params: { name: groupName } });
}

const columns = computed(() => {
    const result: [][] = Array.from({ length: dynamicColumns.value }, () => []);
    if (!dataList.value) {
        return null;
    }
    const totalTags = dataList.value.length;
    const column = dynamicColumns.value;

    const columnNum = Math.floor(totalTags / column)
    const addColumn = totalTags % column
    let col = 0, currentIndex = 0;
    for (let index = 0; index < totalTags; index++) {
        if (currentIndex < columnNum + (col < addColumn ? 1 : 0)) {
            currentIndex++;
        } else {
            currentIndex = 1;
            col++;
        }
        if (index == 0 || (dataList.value[index].label != dataList.value[index - 1].label)) {
            result[col].push(dataList.value[index].label)
        }
        result[col].push(dataList.value[index])
    }
    console.log(result);
    return result;
});


const dynamicColumns = computed<number>(() => {
    // 你可以根据实际需求调整这个断点值
    if (currentWidth.value < 768) { // 假设小于768px为竖屏或小尺寸设备
        return 2;
    } else { // 大于等于768px为横屏或大尺寸设备
        return 4;
    }
});

const updateWidth = (): void => {
    let newColumn = window.innerWidth;
    if (currentWidth.value != newColumn) {
        currentWidth.value = newColumn
    }
};

const fetchGroups = () => {
    getGroup().then((data: FormData[] | undefined) => { dataList.value = data })
}

onMounted(() => {
    if (route.fullPath.indexOf("work") != -1) {
        scroll.value = true;
    } else {
        scroll.value = false;
    }
    window.addEventListener('resize', updateWidth);
    fetchGroups();
});

</script>


<style scoped>
.sidebar {
    min-height: 80vh;
}

.main {
    height: calc(100vh - 80px);
    overflow-y: hidden;
    top: 60px;
    background-color: #fefefe;
}
.body-container{
    display: flex;
    width: 75%;
    margin-left: 10%;
    height: 80vh;
}

.header {
    display: flex;
    width: 100%;
    text-align: center;
    margin: 30px 0;
    justify-content: center;
    /* 使子元素在主轴上居中（通常是水平方向） */
}

.group-header {
    font-size: 18px;
    font-weight: 900;
    /* font-family: 'EB Garamond', serif; */
    font-family: 'gf_Work_Sans ,sans-serif';
}

.group-item {
    font-family: 'gf_Work_Sans ,sans-serif';
    /* font-family: "EB Garamond", serif; */
    font-size: 16px;
    color: #636262;
    cursor: pointer;
}

section {
    /* padding: 2rem; */
    text-align: center;
    /* background-color: #fff; */
    margin: 1rem 10%;
    width: 80%;
}

@media (max-width: 900px) {
    .group-item {
        font-size: 14px;
        /* 2 columns */
    }
    .body-container{
        height: auto;
    }
}
</style>
