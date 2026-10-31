<script setup lang="ts">
</script>



<template>
  <el-menu
        ellipsis
        router
        :default-active="$route.path"
        class="el-menu-popper-demo center-menu"
        mode="horizontal"
      > 
    <el-menu-item index="/editorial">Editorial</el-menu-item>
    <el-menu-item index="/commercial">Commercial</el-menu-item>
    <!-- <el-menu-item index="/partner">Video</el-menu-item> -->
    <!-- <el-menu-item index="/team">AI</el-menu-item> -->
    <el-menu-item index="/aboutUs">About us</el-menu-item>
  </el-menu>
</template>


<style scoped>

.el-menu--horizontal {
  --el-menu-horizontal-height: 100%;
}
.el-menu {
  width: 100%;
  border-bottom: none !important;
  min-width: 350px;
  font-family: 'gf_Work_Sans variant0';
}
.center-menu {
  display: flex;
  justify-content: center; /* 水平居中 */
  border-bottom:none;
}
.el-menu-item {
  font-size:1em;
  padding: 0 10px;
}
@media (min-width: 1024px) {
  .el-menu-item {
    font-size:2em;
    padding: 0 10%;
  }
}

.el-row {
  margin-bottom: 20px;
}
.el-row:last-child {
  margin-bottom: 0;
}
.el-col {
  border-radius: 4px;
}

.grid-content {
  border-radius: 4px;
  min-height: 36px;
}
</style>
