export interface Image {
    id: string | number; // 图片的唯一标识符
    url: string;       // 图片的访问 URL
    originalFileName: string;      // 图片名称
    storedFileName:string;
    // 可以根据后台返回的数据添加更多字段，例如：
    // description?: string;
    // createdAt?: string;
  }