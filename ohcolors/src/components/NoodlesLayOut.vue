<template>
  <el-container class="container">
    <el-header>
      <AppHeader />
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
import AppHeader from '../components/noodles/Header.vue';
</script>

<style scoped>
/* 全局样式 */
.container {
  width: 100vw;
  height: 100vh;
}
.el-header {
    border: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    height: 40px !important;
    /* height: 7vh !important; */
    /* -webkit-app-region: drag; */
    background-color: #ffffff;
    width: 100vw;
}
</style>