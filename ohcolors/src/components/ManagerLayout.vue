<template>
  <el-container class="admin-layout-container">
    <el-header class="admin-header">
      <div class="header-content">
        <span class="system-title">后台管理系统</span>
        <div class="user-info">
          <span>welcome back</span>
        </div>
      </div>
    </el-header>

    <el-container class="admin-body-container">
      <el-aside width="200px" class="admin-sidebar">
        <el-menu :default-active="$route.path" class="el-menu-vertical-demo" background-color="#545c64"
          text-color="#fff" active-text-color="#ffd04b" :router="true">


          <el-menu-item index="/admin"> <el-icon>
              <Setting />
            </el-icon> <span>Home</span>
          </el-menu-item>

          <el-menu-item index="/admin/editorial"> <el-icon>
              <Setting />
            </el-icon> <span>Artists</span>
          </el-menu-item>


          <el-menu-item index="/admin/about"> <el-icon>
              <Picture />
            </el-icon>
            <span>About</span>
          </el-menu-item>

        </el-menu>
      </el-aside>

      <el-main class="admin-main-content">
        <router-view />
      </el-main>
    </el-container>
  </el-container>
</template>

<script setup lang="ts">
import { ElContainer, ElHeader, ElAside, ElMain } from 'element-plus';
import { Picture, Setting } from '@element-plus/icons-vue'; // 导入 Plus 图标，需要安装 @element-plus/icons-vue

// 这里不需要引入 ImageUploadArea 或 ElTable 等，因为这些是属于具体页面的内容
</script>

<style scoped>
/* 将 App.vue 中的布局相关样式移到这里 */
.admin-layout-container {
  width: 100vw;
  height: 100vh;
}

.admin-header {
  background-color: #545c70;
  color: #fff;
  line-height: 60px;
  padding: 0 20px;
}

.header-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  height: 60px;
}

.system-title {
  font-size: 20px;
  font-weight: bold;
}

.user-info {
  font-size: 14px;
}

.admin-body-container {
  height: calc(100vh - 60px);
  /* 减去头部高度 */
}


.admin-sidebar {
  background-color: #545c64;
  color: #fff;
  overflow-y: auto;
}

.sidebar-menu p {
  padding: 15px 20px;
  margin: 0;
  cursor: pointer;
  transition: background-color 0.3s ease;
}

.sidebar-menu p:hover {
  background-color: #434a52;
}


.admin-main-content {
  --el-main-padding: 0px;
  background-color: #fff;
  overflow-y: auto;
}

/* 可能需要调整 App.vue 中 html, body 的样式来确保 100vh 工作正常 */
</style>