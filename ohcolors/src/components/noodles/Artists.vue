<script setup lang="ts">

import { ref, markRaw, onMounted,watch, onUnmounted  } from 'vue';

import list from './AritistsList.vue'
import grid from './AritistsGrid.vue'
const currentComponent = ref();
function switchView(view: string) {
  if (view == 'list') {
    currentComponent.value = markRaw(list)
  } else {
    currentComponent.value = markRaw(grid)
  }
}
onMounted(() => {
  const savedLayout = sessionStorage.getItem('savedLayuOut');
  if (savedLayout) {
    switchView(savedLayout)    
  }else{
    currentComponent.value= markRaw(grid)
  }
});
const saveSettings = ()=>{
  sessionStorage.setItem('savedLayuOut', currentComponent.value==list?"list":"grid");
}

onUnmounted(()=>{
  saveSettings()
})

// 可选：监听变化并立即保存
watch(currentComponent, () => {
  saveSettings();
});

</script>

<template>
  <div class="main">
    <div class="header">
      <h3 :class="{ active: currentComponent !== grid }" @click="switchView('grid')" >
        GRID VIEW
      </h3>
      <h3>|</h3>
      <h3 :class="{ active: currentComponent !== list }" @click="switchView('list')"  >
        LIST VIEW
      </h3>
    </div>
    <div class="container">
      <component :is="currentComponent" />
    </div>
  </div>
</template>


<style scoped>
.main {
  height: calc(100vh - 80px);
  overflow-y: hidden;
  top: 60px;
  background-color: #fefefe;
}

.header {
  display: flex;
  width: 100%;
  text-align: center;
  margin: 30px 0;
  justify-content: center;
  /* 使子元素在主轴上居中（通常是水平方向） */
}

.header h3 {
  font-size: 12px;
  cursor: pointer;
  padding: 10px;
  /* border-bottom: 2px solid transparent; */
}

.header h3.active {
  border-bottom-color: #adadad;
  color: #adadad;
}

.container {
  width: 100%;
  height: 20%;
}

@media (max-width: 900px) {
  .header {
    margin: 5px 0;
  }

  .header h3 {
    padding: 5px;
    margin: 5px 0;
  }
}
</style>
