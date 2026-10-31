<template>
    <el-container>
        <el-header>
            <Header />
        </el-header>
        <el-main>
            <router-view v-slot="{ Component, route }">
                <keep-alive v-if="route.meta.keepAlive">
                    <component :is="Component" />
                </keep-alive>
                <component v-else :is="Component" />
            </router-view>
        </el-main>
    </el-container>
</template>

<script setup lang="ts">
// 基本布局通常不需要太多脚本

import Header from '../components/front/Header.vue';


</script>

<style scoped>
.logo {
    height: 6em;
    padding: 1.5em;
    will-change: filter;
    transition: filter 300ms;
}

.logo:hover {
    filter: drop-shadow(0 0 2em #646cffaa);
}

.logo.vue:hover {
    filter: drop-shadow(0 0 2em #42b883aa);
}

.container {
    margin-top: 5px;
    height: calc(100vh - 40px);
}

.el-header {
    border: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    height: 7vh !important;
    -webkit-app-region: drag;
    background-color: #ffffff;
    width: 100vw;
}

.el-main {
    border: 0 !important;
    padding: 0 !important;
    width: 100vw;
    height: 93vh;
    background-color: #fafafa;
    overflow: hidden !important;
}
</style>