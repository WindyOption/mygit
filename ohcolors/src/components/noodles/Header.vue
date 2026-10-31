<template>
  <header class="app-header">
    <div class="container">
      <div class="logo">
        <a href="/"><img src="@/assets/logo.svg" alt="c2c Lab" /></a>
      </div>

      <nav v-if="!isMobile" class="desktop-menu">
        <ul>
          <li v-for="item in menuItems" :key="item.name">
            <a :href="item.path">{{ item.text }}</a>
          </li>
        </ul>
      </nav>

      <div v-if="isMobile" @click="toggleMobileMenu" class="hamburger-button" :aria-expanded="isMobileMenuOpen"
        aria-label="Toggle menu">
        <span class="hamburger-icon">
          <span class="line line1"></span>
          <span class="line line2"></span>
          <span class="line line3"></span>
        </span>
      </div>

      <Transition name="slide-fade">
        <nav v-if="isMobile && isMobileMenuOpen" class="mobile-menu">
          <ul>
            <li v-for="item in menuItems" :key="item.name">
              <router-link :to="item.path" :key="item.name" @click="closeMobileMenu">{{ item.text }}
              </router-link>
            </li>
          </ul>
        </nav>
      </Transition>
    </div>
  </header>
</template>

<script setup lang="ts">
import { ref, onMounted, onUnmounted, computed,watch  } from 'vue';

interface MenuItem {
  name: string;
  text: string;
  path: string;
}

const menuItems: MenuItem[] = [
  { name: 'home', text: 'HOME', path: '/' },
  { name: 'products', text: 'WORK', path: '/work'},
  // { name: 'about', text: 'AI', path: '/ai' },
  // { name: 'contact', text: 'VIDEO', path: '/video' },
  { name: 'aboutUs', text: 'ABOUT', path: '/about' },
];

const screenWidth = ref(window.innerWidth);
const isMobileMenuOpen = ref(false);

// 定义移动端断点
const mobileBreakpoint = 768; // px

const isMobile = computed(() => screenWidth.value < mobileBreakpoint);

const updateScreenWidth = () => {
  screenWidth.value = window.innerWidth;
  // 如果从移动端切换到桌面端，并且移动菜单是打开的，则关闭它
  if (!isMobile.value && isMobileMenuOpen.value) {
    isMobileMenuOpen.value = false;
  }
};

const toggleMobileMenu = () => {
  isMobileMenuOpen.value = !isMobileMenuOpen.value;
};

const closeMobileMenu = () => {
  // 点击菜单项后关闭移动菜单
  isMobileMenuOpen.value = false;
};

const handleContextMenu = (event: MouseEvent) => {
  event.preventDefault();
};

onMounted(() => {
  document.addEventListener('contextmenu', handleContextMenu);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'F12') {
      e.preventDefault(); // 禁用F12键
    }
  });
  window.addEventListener('resize', updateScreenWidth);
  // 初始化时检查一次
  updateScreenWidth();
});

onUnmounted(() => {
  document.removeEventListener('contextmenu', handleContextMenu);
  window.removeEventListener('resize', updateScreenWidth);
});

</script>

<style scoped>
.app-header {
  font-family: 'gf_Work_Sans ,sans-serif';
  background-color: #fbfbfb;
  color: white;
  /* padding: 1rem 0; */
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
  /* position: relative; */
  /* 为了移动菜单的定位 */
}

.container {
  /* max-width: 1200px; */
  margin: 0 auto;
  padding: 7px 13px 8px;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.logo a {
  display: flex;
  align-items: center;
}

.logo img {
  /* SVG无空白边距，直接按需要的高度显示 */
  height: 26px;
  display: block;
}

/* 桌面菜单 */
.desktop-menu ul {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  gap: 1.5rem;
}

.desktop-menu a {
  color: black;
  text-decoration: none;
  font-size: 12px;
  transition: color 0.3s ease;
}

.desktop-menu a:hover {
  color: #bbbbbb;
}

.hamburger-button {
  background: none;
  border: none;
  /* color: white; */
  cursor: pointer;
  padding: 2px;
  /* 内边距，影响点击区域和感知大小 */
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  /* 当 height 增加时，这里的空间分配会使间距变大 */
  width: 30px;
  /* 图标线条的宽度 */
  height: 30px;
  /* 原来是 25px，现在增加到 28px。你可以尝试 30px 或其他值，直到满意为止 */
  /* 增加这个高度会给线条之间提供更多空间 */
}

/* .hamburger-button :focus {
    outline: none;
} */

.hamburger-icon .line {
  display: block;
  width: 100%;
  /* 线条宽度相对于 .hamburger-button */
  height: 3px;
  /* 线条的粗细 */
  background-color: black;
  margin: 3px 0;
  /* border-radius: 3px; */
  border: none;
  transition: all 0.3s ease-in-out;
}


/* 汉堡包动画 (当菜单打开时) */
.hamburger-button[aria-expanded="true"] .line1 {
  transform: rotate(45deg) translate(4px, 4px);
}

.hamburger-button[aria-expanded="true"] .line2 {
  opacity: 0;
}

.hamburger-button[aria-expanded="true"] .line3 {
  transform: rotate(-45deg) translate(4px, -4px);
}


/* 移动端菜单 */
.mobile-menu {
  position: absolute;
  top: 50px;
  /* 紧接着header下方 */
  left: 0;
  right: 0;
  background-color: #fefefe;
  /* 稍有区别的背景色 */
  padding: 1rem;
  box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
  z-index: 1000;
  /* 确保在最上层 */
  max-height: 100%;
}

.mobile-menu ul {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  /* 菜单项居中 */
}

.mobile-menu li {
  width: 100%;
  text-align: left;
}

.mobile-menu a {
  color: black;
  text-decoration: none;
  font-size: 1.1rem;
  padding: 0.75rem 0;
  display: block;
  /* 使整个区域可点击 */
  width: 100%;
  transition: background-color 0.3s ease;
}

.mobile-menu a:hover {
  color: #bbbbbb;
}

/* Transition动画 */
.slide-fade-enter-active {
  transition: all 0.3s ease-out;
}

.slide-fade-leave-active {
  transition: all 0.3s cubic-bezier(1, 0.5, 0.8, 1);
}

.slide-fade-enter-from,
.slide-fade-leave-to {
  transform: translateY(-20px);
  opacity: 0;
}
</style>