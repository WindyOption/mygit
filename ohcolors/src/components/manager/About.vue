<template>
  <div class="main">
    <el-form-item>
        <el-button type="primary" @click="addRow">添加分组</el-button>
        <el-button type="primary" @click="submitForm">提交</el-button>
      </el-form-item>
    <span>#号包围的文字加粗，多个#号包围加粗加大</span>
    <br />
    <el-form :model="formData" :rules="rules" ref="formRef" label-width="100px" class="demo-ruleForm">
      <div v-for="(item, index) in formData" :key="index" style="margin-top: 10px;">
        <el-form-item label="title" prop="title">
          <el-input v-model="item.title"></el-input>
        </el-form-item>
        <el-form-item label="content" prop="content">
          <el-input v-model="item.content" type="textarea" :rows="2" :autosize="{ minRows: 2, maxRows: 15 }"></el-input>
        </el-form-item>
        <el-button type="primary" @click="deleteRow(item.title)">删除</el-button>
      </div>
    </el-form>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { getSetting, saveSetting } from '@/services/api'; // 导入 API 函数
import { ElMessage } from 'element-plus';
const formRef = ref();

const formData = reactive([
  {
    title: '',
    content: '',
  }
]);


onMounted(() => {
  getSetting('about').then((res) => {
    console.log(JSON.parse(res.contents));
    if (res.contents) {
      formData.splice(0, formData.length, ...JSON.parse(res.contents));
      console.log(formData);
    }
  }).catch(() => { });
})
const rules = reactive({
  // username: [{ required: true, message: '请输入用户名', trigger: 'blur' }],
  // password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
});

const submitForm = () => {
  formRef.value.validate((valid) => {
    if (valid) {
      console.log(formData);
      saveSetting({ name: 'about', contents: JSON.stringify(formData) }).then((data) => {
        console.log(data);
        ElMessage({
          message: '保存成功',
          type: 'success',
        })
      }).catch(() => { });
      // 表单验证通过,提交表单数据
    } else {
      console.log('表单验证失败');
      return false;
    }
  });
};
const addRow = () => {
  formData.push({
    title: '',
    content: '',
  });
}
const deleteRow = (title: string) => {
  const index = formData.findIndex((item) => item.title === title);
  if (index !== -1) {
    formData.splice(index, 1);
  }
}


</script>

<style scoped>
.image-item {
  border: 1px solid #ccc;
  padding: 10px;
  margin: 10px;
  text-align: center;
  width: 150px;
  /* 可以根据需要调整 */
}

.image-thumbnail {
  max-width: 100%;
  height: auto;
}
</style>