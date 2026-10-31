<template>
    <div style="width: 95%;padding-left: 3%;height: 80vh;" v-if="scroll">
        <el-scrollbar class="sidebar">
            <div v-for="(value, key) in columns" :key="key">
                <div class='imageHeader'>{{ value[0] }}</div>
                <div class="image-grid">
                    <div v-for="group in value[1]" :key="group.name" class="image-item" @click="viewDetail(group.name)">
                        <el-image class="image" fit="contain" :src="group.imageUrl" lazy />
                        <!-- <el-image class="image" src="https://artandcommerce.com/wp-content/uploads/2024/09/abr20230801z139t01.jpg" lazy /> -->
                        <div class="text">{{ group.name }}</div>
                    </div>
                </div>
            </div>
        </el-scrollbar>
    </div>
    <div v-else v-for="(value, key) in columns" :key="key">
        <div class='imageHeader'>{{ value[0] }}</div>
        <div class="image-grid">
            <div v-for="group in value[1]" :key="group.name" class="image-item" @click="viewDetail(group.name)">
                <el-image class="image" fit="contain" :src="group.imageUrl" lazy />
                <!-- <el-image class="image" src="https://artandcommerce.com/wp-content/uploads/2024/09/abr20230801z139t01.jpg" lazy /> -->
                <div class="text">{{ group.name }}</div>
            </div>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { getGroup } from '@/services/api'; // 导入 API 函数
import { useRouter,useRoute } from 'vue-router';

const router = useRouter();
const route = useRoute(); // 获取当前路由对象

const dataList = ref();
const scroll = ref(true);
const currentWidth = ref<number>(window.innerWidth);


const fetchGroups = () => {
    getGroup().then((data: FormData[] | undefined) => { dataList.value = data })
}
const columns = computed(() => {
    if (!dataList.value) {
        return null;
    }
    let acc = new Map();
    for (let i = 0; i < dataList.value.length; i++) {
        let data = dataList.value[i]
        let key: string = data['label'];
        let arr: [];
        if (acc.has(key)) {
            arr = acc.get(key)
        } else {
            arr = []
            acc.set(key, arr)
        }
        arr.push(data)
    }
    return Array.from(acc.entries());
});
const viewDetail = (groupName: string) => {
    router.push({ name: `group`, params: { name: groupName} });
}

// const dynamicColumns = computed<number>(() => {
//     // 你可以根据实际需求调整这个断点值
//     if (currentWidth.value < 768) { // 假设小于768px为竖屏或小尺寸设备
//         return 2;
//     } else { // 大于等于768px为横屏或大尺寸设备
//         return 4;
//     }
// });

const updateWidth = (): void => {
    let newColumn = window.innerWidth;
    if (currentWidth.value != newColumn) {
        currentWidth.value = newColumn
    }
};
onMounted(() => {
    if(route.fullPath.indexOf("work") != -1){
        scroll.value = true;
    }else{
        scroll.value = false;
    }
    window.addEventListener('resize', updateWidth);
    fetchGroups();
});

</script>


<style scoped>
.imageHeader {
    margin: 20px 0;
    font-weight: 900;
    text-align: left;
    font-size: 18px;
    /* font-family: "EB Garamond", serif; */
    font-family: 'gf_Work_Sans ,sans-serif';
}

.image-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
    justify-content: flex-start;
}

.image-item {
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 24%;
    /* 4 columns */
    box-sizing: border-box;
}

.image-item :hover {
    cursor: pointer
}

.image {
    width: 100%;
    height: 100%;
    aspect-ratio: 1 / 1;
    /* Ensure the image is a square */
    /* border-radius: 8px; */
}

.text {
    margin: 5px 0 10px 0;
    font-size: 14px;
    /* font-family: "EB Garamond", serif; */
    font-family: 'gf_Work_Sans ,sans-serif';
    /* height: 10%; */
}

@media (max-width: 900px) {
    .image-item {
        width: 48%;
        /* 2 columns */
    }
}
</style>
