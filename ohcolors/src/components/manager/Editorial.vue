<template>
  <div id="app" style="height: 100%;">
    <el-container class="layout-container-demo" style="height: 100%;overflow: hidden;">
      <el-aside width="35%" style="border-right: 1px solid #dcdfe6;height: 100%;">
        <el-header style="height: 20%;">
          <el-input-tag v-model="labelValue" @change="updateTag" draggable placeholder="Please input" />
          <el-button type="primary" @click="handleAddGroup" style="margin-top: 20px;">新增图集</el-button>
        </el-header>
        <el-main style="height: 80%;">
          <el-scrollbar>
            <el-table :data="dataList" @current-change="rowSelect">
              <el-table-column prop="label" label="标签" width="70" />
              <el-table-column prop="name" label="图集" width="70" />
              <el-table-column prop="description" label="描述" />
              <!-- <el-table-column prop="labelSort" label="分组排序" /> -->
              <el-table-column prop="sorts" label="排序" width="60" />
              <el-table-column label="操作" width="140">
                <template #default="{ row }">
                  <el-button type="danger" @click="handleUpdateGroup(row)" size="small">修改</el-button>
                  <el-button type="danger" @click="handleDeleteGroup(row.id)" size="small">删除</el-button>
                </template>
              </el-table-column>
            </el-table>
          </el-scrollbar>
        </el-main>
      </el-aside>
      <el-main style="height: 100%;">
        <div v-if="showForm" style="height: 100%;">
          <el-header>
            <el-upload class="upload-demo" :http-request="handleImageUpload" multiple :show-file-list=false>
              <el-button type="primary">点击上传</el-button>
            </el-upload>
          </el-header>
          <el-main style="height: 85%;">
            <el-scrollbar>
              <el-table :data="images" v-loading="loading" stripe style="width: 100%" v-if="!loading">
                <el-table-column label="图片" width="120">
                  <template #default="{ row }">
                    <el-image style="width: 80px; height: 80px" :src="row.scaleImageUrl" fit="cover"
                      :preview-src-list="[row.url]" preview-teleported />
                  </template>
                </el-table-column>

                <el-table-column prop="originalFileName" label="名称" />

                <el-table-column prop="size" label="大小">
                  <template #default="{ row }">
                    {{ row.size > 1024 ? (row.size / 1024).toFixed(2) + 'MB' : row.size + 'KB' }}
                  </template>

                </el-table-column>
                <el-table-column prop="uploadTimestamp" label="时间" />
                <el-table-column prop="sort" label="排序">
                  <template #default="{ row, column, $index }" style="width:100%;height: 100%;">
                    <span v-if="!isEditing(row, column.property as string)"
                      @click="startEditing(row, column.property as string, $index)" class="editable-cell-span">
                      {{ row.sort }} </span>
                    <el-input v-else v-model="editingValue" ref="editInputRef"
                      @blur="finishEditing(row, column.property as string, true)"
                      @keyup.enter="finishEditing(row, column.property as string, true)"
                      @keyup.escape="finishEditing(row, column.property as string, false)" size="small"
                      style="width:100%;height: 100%;" />
                  </template>

                </el-table-column>

                <el-table-column prop="id" label="ID" width="100" />

                <el-table-column label="操作">
                  <template #default="{ row }">
                    <el-button type="danger" @click="handleDeleteImage(row.id)" size="small">删除</el-button>
                  </template>
                </el-table-column>
              </el-table>
            </el-scrollbar>
          </el-main>
        </div>
      </el-main>
    </el-container>
  </div>

  <el-dialog v-model="dialogFormVisible" title="" width="500">
    <el-form :model="form">
      <el-form-item label="label">
        <el-select v-model="form.label" placeholder="Select" size="large" style="width: 240px">
          <el-option v-for="item in labelValue" :key="item" :label="item" :value="item" />
        </el-select>
      </el-form-item>
      <el-form-item label="name">
        <el-input v-model="form.name" autocomplete="off" />
      </el-form-item>
      <el-form-item label="description">
        <el-input v-model="form.description" autocomplete="off" />
      </el-form-item>
      <el-form-item label="sorts">
        <el-input v-model="form.sorts" autocomplete="off" />
      </el-form-item>
    </el-form>
    <template #footer>
      <div class="dialog-footer">
        <el-button @click="dialogFormVisible = false">Cancel</el-button>
        <el-button type="primary" @click="saveGroup">
          Confirm
        </el-button>
      </div>
    </template>
  </el-dialog>

</template>

<script setup lang="ts">// <-- 添加 lang="ts"
import { ref, onMounted, nextTick, reactive } from 'vue';
import { ElButton, ElTable, ElTableColumn, ElImage, ElInput, ElMessage } from 'element-plus';

import 'element-plus/es/components/message/style/index'; // 导入 ElMessage 样式
import { getSetting, saveSetting, getGroup, deleteGroup, createGroup, getImages, deleteImage, updateImage } from '@/services/api'; // 导入 API 函数

import type { Image } from '@/types'; // <-- 导入类型定义
import { uploadImage } from '../../services/api';
const labelValue = ref<string[]>()

const dialogFormVisible = ref(false)
const form = reactive({
  id: '',
  name: '',
  label: '',
  description: '',
  sorts: ''
})
const groupId = ref('')


const fetchSetting = () => {
  getSetting("label").then((data: any) => {
    if (data && data.contents) {
      labelValue.value = JSON.parse(data.contents)
    }
  })
}

const updateTag = () => {
  console.info(labelValue.value);
  const uniqueItems = new Set(labelValue.value);
  if (uniqueItems.size < labelValue.value?.length) {
    ElMessage.info('标签存在');
    fetchSetting()
    return;
  }
  saveSetting({ name: 'label', contents: JSON.stringify(labelValue.value) }).then(() => fetchGroups()).catch(() => {
    ElMessage.info('先删除标签下图集再删除标签');
    fetchSetting()
  });
}

const saveGroup = () => {
  if(!form.label || !form.name ){
    ElMessage.info('数据不完整');
    return
  }
  createGroup(form).then(() => {
    fetchGroups();
  })
  dialogFormVisible.value = false
}
const handleAddGroup = () => {
  form.id = ''
  dialogFormVisible.value = true
}
const handleUpdateGroup = (row: any) => {
  dialogFormVisible.value = true
  form.id = row.id
  form.name = row.name
  form.label = row.label
  form.description = row.description
  form.sorts = row.sorts
}
const handleDeleteGroup = (id: any) => {
  deleteGroup(id).then(() => {
    groupId.value = ''
    fetchImages()
    fetchGroups()
  })
}
const dataList = ref<FormData[]>();
const rowSelect = (row: any) => {
  if (row) {
    groupId.value = row.id
    showForm.value = true
    fetchImages();
  } else {
    groupId.value = ''
    showForm.value = true
  }
}
const showForm = ref(false);


const images = ref<Image[]>([]); // <-- 为 ref 添加类型：Image 接口的数组
const loading = ref<boolean>(true); // <-- 为 ref 添加类型：布尔值




const handleImageUpload = (options: any) => {
  uploadImage(options.file, groupId.value).then(() => {
    fetchImages()
  })
}
















const error = ref<Error | null>(null); // <-- 为 ref 添加类型：可以是 Error 对象或 null
// 新增：编辑状态相关
const editingCell = ref<{ id: string | number | null; prop: string | null }>({ id: null, prop: null }); // 当前正在编辑的单元格 { 行ID, 属性名 }
const editingValue = ref<string>(''); // 正在编辑的单元格的临时值
const editInputRef = ref<ElInputType | null>(null); // 引用正在编辑的 ElInput 实例
const savingEdit = ref<boolean>(false); // 保存编辑中的状态

// --- Computed / Helper ---
// 判断某个单元格是否处于编辑状态
const isEditing = (row: Image, prop: string): boolean => {
  return editingCell.value.id === row.id && editingCell.value.prop === prop;
};
// 获取图片列表函数
const fetchImages = async (): Promise<void> => { // <-- 明确函数是 async 且返回 void
  loading.value = true;
  error.value = null;
  let gid = groupId.value
  if (!gid) {
    images.value = null
    return;
  }
  try {
    images.value = await getImages(gid); // getImages 已经明确返回 Promise<Image[]>
  } catch (err: any) { // <-- 可以捕获 any 类型的错误，或者更具体的 Error 类型
    error.value = err instanceof Error ? err : new Error(String(err)); // 尝试将错误转换为 Error 对象
    console.error('获取图片列表失败:', err);
  } finally {
    loading.value = false;
  }
};
const fetchGroups = () => {
  getGroup().then((data: FormData[] | undefined) => { dataList.value = data })
}






// 处理图片删除事件
const handleDeleteImage = async (imageId: string | number): Promise<void> => { // <-- 明确参数类型和返回类型
  try {
    console.log(`尝试删除图片: ${imageId}`);
    await deleteImage(imageId); // deleteImage 已经明确返回 Promise<any>
    console.log(`图片 ${imageId} 删除成功`);
    fetchImages(); // 删除成功后重新获取图片列表
  } catch (err) {
    console.error(`删除图片 ${imageId} 失败:`, err);
    alert('删除图片失败，请稍后再试。'); // 给用户一个提示
  }
};

// 开始编辑某个单元格
const startEditing = async (row: Image, prop: string, index: number) => {
  // 如果当前已经在保存中，则不允许开始新的编辑
  if (savingEdit.value) return;

  // 记录正在编辑的单元格
  editingCell.value = { id: row.id, prop: prop };
  // 将当前单元格的值赋给临时编辑值
  editingValue.value = String(row[prop as keyof Image]); // 使用索引签名访问属性，并转为 string

  // 等待 ElInput 渲染，然后获取焦点
  await nextTick();
  if (editInputRef.value) {
    editInputRef.value.focus();
  }
};

// 完成编辑 (保存或取消)
const finishEditing = async (row: Image, prop: string, save: boolean) => {
  // 如果当前单元格不是正在编辑的单元格，则忽略此事件 (例如快速点击其他地方)
  if (!isEditing(row, prop)) {
    // 如果是 blur 事件，且不是当前编辑的单元格，可能是点击了表格外部，需要取消当前编辑
    if (save === true) { // save=true 表示是 blur 或 Enter 触发
      finishEditing(row, prop, false); // 取消当前编辑
    }
    return;
  }

  // 如果正在保存中，则忽略此事件
  if (savingEdit.value) return;

  // 取消编辑
  if (!save) {
    editingCell.value = { id: null, prop: null }; // 退出编辑状态
    editingValue.value = ''; // 清空临时值
    ElMessage.info('取消编辑');
    return;
  }

  // 保存编辑
  // 检查值是否真的发生了变化
  if (editingValue.value !== String(row[prop as keyof Image])) {
    savingEdit.value = true; // 进入保存中状态
    try {
      // 调用 API 更新后台数据
      const updates: { [key: string]: any } = {};
      updates[prop] = editingValue.value; // 构建更新对象
      await updateImage(row.id, updates); // 调用更新 API

      fetchImages(); // 删除成功后重新获取图片列表

      // 更新本地数据 (或者重新 fetchImages)
      // 找到 images 数组中对应的项并更新其属性
      const index = images.value.findIndex(img => img.id === row.id);
      if (index !== -1) {
        images.value[index][prop as keyof Image] = editingValue.value as any; // 更新本地数据
      }

      ElMessage.success('保存成功！');

    } catch (error: any) {
      console.error(`保存编辑失败: ${error}`);
      ElMessage.error(`保存失败：${error.message || '未知错误'}`);
      // 保存失败，可以考虑恢复原始值或者给用户提示刷新页面
    } finally {
      savingEdit.value = false; // 退出保存中状态
      editingCell.value = { id: null, prop: null }; // 退出编辑状态
      editingValue.value = ''; // 清空临时值
    }
  } else {
    // 值没有变化，直接退出编辑状态
    editingCell.value = { id: null, prop: null };
    editingValue.value = '';
    ElMessage.info('值未改变');
  }
};

// 组件挂载后立即获取图片列表
onMounted(() => {
  fetchSetting();
  fetchGroups();
  fetchImages();
});
</script>

<style>
#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-align: center;
  color: #2c3e50;
  /* margin-top: 60px; */
}

.image-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
}

.loading,
.error,
.no-images {
  margin-top: 20px;
  font-size: 1.2em;
}

.error {
  color: red;
}
</style>