// src/services/api.ts
import axios from 'axios'; // 导入 axios 默认实例
import type { AxiosResponse } from 'axios'; // <-- 使用 import type 导入类型
import type { Image } from '@/types'; // 导入图片类型定义

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    'Pragma': 'no-cache',
    'Expires': '0'
    // 如果需要认证，可以在这里添加 token
    // 'Authorization': `Bearer ${yourAuthToken}`
  }
});

export const saveSetting = async (formData: any): Promise<{}> => { // 明确返回 Promise<Image[]> 类型
  try {
    const response: AxiosResponse<{}> = await api.post('/setting/save', formData); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};

export const getSetting = async (formData: any): Promise<{}> => { // 明确返回 Promise<Image[]> 类型
  try {
    const response: AxiosResponse<{}> = await api.get(`/setting/${formData}`); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};
export const saveHomePic = async (file:File): Promise<{}> => { // 明确返回 Promise<Image[]> 类型
  try {
    const formData = new FormData();
    formData.append('file', file); // 'image' 需要和后台接收文件的字段名一致
    const response: AxiosResponse<{}> = await api.post(`/setting/saveHomePic`,formData,{ // 明确响应数据的类型
      headers: {
        'Content-Type': 'multipart/form-data' // 上传文件必须设置这个 Content-Type
      }
    }); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};




export const createGroup = async (formData: any): Promise<{}> => { // 明确返回 Promise<Image[]> 类型
  try {
    const response: AxiosResponse<{}> = await api.post('/group/createGroup', formData); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};

// 获取图片列表
export const getGroupByName = async (gName: any): Promise<Image[]> => { // 明确返回 Promise<Image[]> 类型
  try {
    const response: AxiosResponse<Image[]> = await api.get(`/group/getByName/${gName}`); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};
export const deleteGroup = async (id: any): Promise<{}> => { // 明确返回 Promise<Image[]> 类型
  try {
    const response: AxiosResponse<{}> = await api.post(`/group/${id}`); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};


export const getGroup = async (): Promise<[]> => { // 明确返回 Promise<Image[]> 类型
  try {
    const response: AxiosResponse<[]> = await api.get('/group'); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};

// 获取图片列表
export const getImages = async (gid: any): Promise<Image[]> => { // 明确返回 Promise<Image[]> 类型
  try {
    const response: AxiosResponse<Image[]> = await api.get(`/images/group/${gid}`); // 使用 AxiosResponse<T> 明确响应数据的类型
    return response.data;
  } catch (error) {
    console.error('获取图片列表失败:', error);
    // 抛出错误，或者返回一个特定结构的错误对象/空数组
    throw error;
  }
};


// 上传图片
export const uploadImage = async (file: File, gid: any): Promise<Image> => { // 明确参数类型 File，返回 Promise<Image> 类型
  try {
    const formData = new FormData();
    formData.append('file', file); // 'image' 需要和后台接收文件的字段名一致
    formData.append('groupId', gid)
    const response: AxiosResponse<Image> = await api.post('/images/upload', formData, { // 明确响应数据的类型
      headers: {
        'Content-Type': 'multipart/form-data' // 上传文件必须设置这个 Content-Type
      }
    });
    return response.data;
  } catch (error) {
    console.error('上传图片失败:', error);
    throw error;
  }
};

// 新增：更新图片信息的 API 函数
export const updateImage = async (
  imageId: string | number,
  updates: { [key: string]: any } // 接受一个对象，包含要更新的字段和值
): Promise<Image> => { // 假设后台返回更新后的图片信息
  try {
    // 使用 PUT 或 PATCH 方法，这里示例 PATCH (通常用于部分更新)
    const response: AxiosResponse<Image> = await api.patch(`/images/${imageId}`, updates);
    return response.data;
  } catch (error) {
    console.error(`更新图片 ${imageId} 失败:`, error);
    throw error;
  }
};


// 删除图片 (可选)
export const deleteImage = async (imageId: string | number): Promise<any> => { // 明确参数类型，返回 Promise<any> 或更具体的类型
  try {
    const response: AxiosResponse<any> = await api.delete(`/images/${imageId}`);
    return response.data;
  } catch (error) {
    console.error(`删除图片 ${imageId} 失败:`, error);
    throw error;
  }
};

export default api;